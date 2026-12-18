import { Injectable, Logger } from '@nestjs/common';
import { createHash } from 'node:crypto';
import type { Client } from '@larksuiteoapi/node-sdk';
import { callLarkJson } from '../../common/lark-openapi';
import { BASE_TOKEN, TABLES } from './service-center.config';
import type { BaseRow } from './base-value';
import type { BaseFilter } from './base.repository';
import {
  PROJECT_DISPATCH_FIELDS,
  planProjectDispatch,
  PROVIDER_DISPATCH_FIELDS,
} from './project-dispatch.plan';
import {
  CRM_BASE,
  CRM_GRID_TABLE,
  CRM_GRID_FIELDS,
  GRID_SYNC_FIELDS,
  STAFF_SYNC_FIELDS,
  planGrids,
  planStaff,
  validateSource,
  type SyncChange,
} from './grid-sync.plan';

export interface SyncResult {
  sourceCount: number;
  staffCreated: number;
  staffUpdated: number;
  gridsCreated: number;
  gridsUpdated: number;
  projectsUpdated: number;
}
interface WriteResponse {
  code?: number;
  msg?: string;
  data?: { records?: BaseRow[] };
}

@Injectable()
export class GridSyncService {
  private running = false;
  private readonly logger = new Logger(GridSyncService.name);

  private async scan(
    appToken: string,
    tableId: string,
    fields: string[],
    filter?: BaseFilter,
    maxRows = 2000,
  ): Promise<BaseRow[]> {
    const rows: BaseRow[] = [];
    const cursors = new Set<string>();
    let cursor: string | undefined;
    do {
      const result = await callLarkJson(
        { operation: 'bitable.appTableRecord.search' },
        (client: Client) =>
          client.bitable.appTableRecord.search({
            path: { app_token: appToken, table_id: tableId },
            params: {
              page_size: 500,
              page_token: cursor,
              user_id_type: 'union_id',
            },
            data: { field_names: fields, filter, automatic_fields: false },
          }),
      );
      if (!Array.isArray(result.data?.items))
        throw new Error('网格同步读取格式异常');
      rows.push(...result.data.items);
      if (rows.length > maxRows) throw new Error('网格同步读取数量超限');
      cursor = result.data.has_more ? result.data.page_token : undefined;
      if (result.data.has_more && (!cursor || cursors.has(cursor)))
        throw new Error('网格同步分页异常');
      if (cursor) cursors.add(cursor);
    } while (cursor);
    if (new Set(rows.map((row: BaseRow) => row.record_id)).size !== rows.length)
      throw new Error('网格同步读取记录重复');
    return rows;
  }

  private async apply(
    key: 'staff' | 'grids' | 'projects',
    changes: SyncChange[],
  ): Promise<{ created: number; updated: number; rows: BaseRow[] }> {
    const rows: BaseRow[] = [];
    let created = 0;
    let updated = 0;
    for (const mode of ['create', 'update'] as const) {
      const selected: SyncChange[] = changes.filter((change: SyncChange) =>
        mode === 'update' ? Boolean(change.recordId) : !change.recordId,
      );
      for (let offset = 0; offset < selected.length; offset += 100) {
        const batch: SyncChange[] = selected.slice(offset, offset + 100);
        const hash: string = createHash('sha256')
          .update(
            key +
              ':' +
              batch
                .map((change: SyncChange) => change.key)
                .sort()
                .join(','),
          )
          .digest('hex');
        const clientToken: string = `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-a${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
        // 表和字段只来自固定同步计划；不接受前端传入的写入目标。
        const result: WriteResponse = await callLarkJson(
          {
            operation:
              mode === 'create'
                ? 'bitable.appTableRecord.batchCreate'
                : 'bitable.appTableRecord.batchUpdate',
          },
          (client: Client) =>
            client.request<WriteResponse>({
              url: `/open-apis/bitable/v1/apps/${BASE_TOKEN}/tables/${TABLES[key]}/records/batch_${mode}`,
              method: 'POST',
              params:
                mode === 'create' ? { client_token: clientToken } : undefined,
              data: {
                records: batch.map((change: SyncChange) => ({
                  ...(change.recordId ? { record_id: change.recordId } : {}),
                  fields: change.fields,
                })),
              },
            }),
        );
        if (
          !Array.isArray(result.data?.records) ||
          result.data.records.length !== batch.length ||
          result.data.records.some((row: BaseRow) => !row.record_id)
        )
          throw new Error('网格写入回执不明确，停止本轮，等待下次按来源ID核对');
        rows.push(...result.data.records);
        if (mode === 'create') created += batch.length;
        else updated += batch.length;
      }
    }
    return { created, updated, rows };
  }

  async sync(): Promise<SyncResult> {
    if (this.running) throw new Error('已有网格同步任务运行中');
    if (process.env.AISERVICE_GRID_SYNC_ENABLED !== 'true')
      throw new Error('网格后台同步尚未启用');
    this.running = true;
    try {
      const source: BaseRow[] = await this.scan(
        CRM_BASE,
        CRM_GRID_TABLE,
        CRM_GRID_FIELDS,
      );
      validateSource(source);
      const currentGrids: BaseRow[] = await this.scan(
        BASE_TOKEN,
        TABLES.grids,
        GRID_SYNC_FIELDS,
      );
      const currentStaff: BaseRow[] = await this.scan(
        BASE_TOKEN,
        TABLES.staff,
        STAFF_SYNC_FIELDS,
      );
      const staffChanges: SyncChange[] = planStaff(source, currentStaff);
      const staffResult = await this.apply('staff', staffChanges);
      const staffById = new Map<string, BaseRow>(
        currentStaff.map((row: BaseRow) => [row.record_id, row]),
      );
      // 使用成功回执，不依赖Base异步链路立即读回新增人员。
      staffResult.rows.forEach((row: BaseRow) =>
        staffById.set(row.record_id, {
          ...row,
          fields: { ...staffById.get(row.record_id)?.fields, ...row.fields },
        }),
      );
      const gridResult = await this.apply(
        'grids',
        planGrids(source, currentGrids, [...staffById.values()], Date.now()),
      );
      const gridById = new Map<string, BaseRow>(
        currentGrids.map((row: BaseRow) => [row.record_id, row]),
      );
      gridResult.rows.forEach((row: BaseRow) =>
        gridById.set(row.record_id, {
          ...row,
          fields: { ...gridById.get(row.record_id)?.fields, ...row.fields },
        }),
      );
      const projects: BaseRow[] = await this.scan(
        BASE_TOKEN,
        TABLES.projects,
        PROJECT_DISPATCH_FIELDS,
        {
          conjunction: 'and',
          conditions: [
            { field_name: '演示数据', operator: 'is', value: ['false'] },
          ],
          children: [
            {
              conjunction: 'or',
              conditions: [
                {
                  field_name: '所属服务网格',
                  operator: 'isNotEmpty',
                  value: [],
                },
                {
                  field_name: '项目指定接单负责人',
                  operator: 'isNotEmpty',
                  value: [],
                },
                {
                  field_name: '默认接单负责人',
                  operator: 'isNotEmpty',
                  value: [],
                },
                { field_name: '售后负责经销商', operator: 'isNotEmpty', value: [] },
                {
                  field_name: '接单负责人来源',
                  operator: 'is',
                  value: ['跟随网格'],
                },
                {
                  field_name: '接单负责人来源',
                  operator: 'is',
                  value: ['项目指定'],
                },
              ],
            },
          ],
        },
        50000,
      );
      const currentProviders: BaseRow[] = await this.scan(
        BASE_TOKEN, TABLES.providers, PROVIDER_DISPATCH_FIELDS,
      );
      const dispatchResult = await this.apply(
        'projects',
        planProjectDispatch(
          projects,
          [...gridById.values()],
          [...staffById.values()],
          currentProviders,
        ),
      );
      const result: SyncResult = {
        sourceCount: source.length,
        staffCreated: staffResult.created,
        staffUpdated: staffResult.updated,
        gridsCreated: gridResult.created,
        gridsUpdated: gridResult.updated,
        projectsUpdated: dispatchResult.updated,
      };
      this.logger.log(
        JSON.stringify({ event: 'crm-grid-sync-complete', ...result }),
      );
      return result;
    } finally {
      this.running = false;
    }
  }
}
