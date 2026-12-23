import { createHash } from 'node:crypto';
import { DRIZZLE_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { ReadCache } from './read-cache';
import {
  Optional, Inject, Injectable,
  BadGatewayException,
  BadRequestException,
  ForbiddenException,
  ServiceUnavailableException,
} from '@nestjs/common';
import type {
  EntityKey,
  FieldValue,
  ProjectResourceKey,
} from '@shared/api.interface';
import { callLarkJson, LarkOpenApiException } from '../../common/lark-openapi';
import { BASE_TOKEN, TABLES, definition } from './service-center.config';
import { ids, text, type BaseRow } from './base-value';
import type { Client } from '@larksuiteoapi/node-sdk';
import { createSubsystemSchema, existingSubsystemSchema, updateSubsystemSchema, subsystemDisplayName, SUBSYSTEM_NUMBER_PATTERN, SOFTWARE_SYSTEM_OPTIONS } from '@shared/subsystem-management';

type SearchData = NonNullable<
  Parameters<Client['bitable']['appTableRecord']['search']>[0]
>['data'];
export type BaseFilter = NonNullable<SearchData>['filter'];
export type BaseTableKey = EntityKey | ProjectResourceKey | 'responsibilityClauses';
const READ_TABLES: Record<BaseTableKey, string> = {
  ...TABLES,
  subsystems: 'tbloAMJfYOKuXrxI',
  contracts: 'tbl8FkJyOBhBTfXl',
  responsibilities: 'tblQ8cgaslPMSkuf',
  responsibilityClauses: 'tblseKwT4LVrz2YW',
};
export interface RowsResult {
  items?: BaseRow[];
  has_more?: boolean;
  page_token?: string;
  total?: number;
}
interface NativeResult {
  code?: number;
  msg?: string;
  data?: {
    items?: BaseRow[];
    records?: BaseRow[];
    record?: BaseRow;
    has_more?: boolean;
    page_token?: string;
    total?: number;
  };
}
@Injectable()
export class BaseRepository {
  readonly reads: ReadCache;
  constructor(@Optional() @Inject(DRIZZLE_DATABASE) db?: PostgresJsDatabase) {
    this.reads = new ReadCache(db);
  }
  configured(): boolean {
    return Boolean(process.env.LARK_APP_ID && process.env.LARK_APP_SECRET);
  }
  /** Dedicated automation gate; does not enable frontend or general archive writes. */
  async writeResponsibilitySync(
    key: 'responsibilityClauses' | 'responsibilities', values: Record<string, FieldValue>,
    requestId: string, id?: string,
  ): Promise<BaseRow> {
    const mode = key === 'responsibilityClauses' ? process.env.AISERVICE_CONTRACT_OCR_MODE : process.env.AISERVICE_BATCH_SYNC_MODE;
    if (!this.configured() || !['demo', 'enabled'].includes(mode || '')) throw new ForbiddenException('责任后台写入未开启');
    const contractNo = String(values['合同号'] || '');
    if (!contractNo.trim() || (mode === 'demo' && !contractNo.startsWith('DEMO-'))) throw new ForbiddenException('不允许写入此合同');
    if (id) {
      const row = await this.get(key, id);
      if (!row || text(row.fields['合同号']) !== contractNo) throw new ForbiddenException('合同记录已改变');
      if (key === 'responsibilityClauses' && (text(row.fields['条款核实状态']) !== '待核实'
        || !text(row.fields['备注']).startsWith('[AUTO-OCR:v1]')))
        throw new ForbiddenException('人工或已核实条款禁止自动覆盖');
      if (key === 'responsibilities' && (text(row.fields['来源系统']) !== '合同平台每日增量'
        || text(row.fields['记录来源']) !== '业务事件生成'))
        throw new ForbiddenException('人工和历史责任禁止自动覆盖');
    }
    const url = `/open-apis/bitable/v1/apps/${BASE_TOKEN}/tables/${READ_TABLES[key]}/records${id ? '/' + id : '/batch_create'}`;
    const result: NativeResult = await callLarkJson({ operation: id ? 'bitable.appTableRecord.update' : 'bitable.appTableRecord.batchCreate' },
      (client: Client) => client.request<NativeResult>({ url, method: id ? 'PUT' : 'POST',
        params: id ? undefined : { client_token: requestId }, data: id ? { fields: values } : { records: [{ fields: values }] } }));
    const row = id ? result.data?.record : result.data?.records?.[0];
    if (!row?.record_id) throw new BadGatewayException('责任写入结果待核对，将按生成键重查');
    return row;
  }
  writesEnabled(): boolean {
    return this.configured() && process.env.AISERVICE_WRITES_ENABLED === 'true';
  }
  demoWritesOnly(): boolean {
    return process.env.AISERVICE_DEMO_WRITES_ONLY === 'true';
  }
  responsibilityBatchCreatesEnabled(): boolean {
    return this.configured() && ['demo', 'enabled'].includes(process.env.AISERVICE_RESPONSIBILITY_CREATE_MODE || '');
  }
  async createResponsibilityBatch(values: Record<string, FieldValue>, requestId: string): Promise<BaseRow> {
    if (!this.responsibilityBatchCreatesEnabled()) throw new ForbiddenException('暂未开放批次服务责任新增');
    // This narrow gate permits only INSERT into the batch table. Other archives remain read-only.
    if (process.env.AISERVICE_RESPONSIBILITY_CREATE_MODE === 'demo') {
      const clauseIds: string[] = ids(values['合同服务条款']);
      const clauses: BaseRow[] = await this.batchGet('responsibilityClauses', clauseIds);
      if (clauseIds.length !== 1 || clauses.length !== 1
        || !String(values['合同号']).startsWith('DEMO-')
        || text(clauses[0].fields['合同号']) !== values['合同号']
        || !text(clauses[0].fields['条款名称']).startsWith('【演示】'))
        throw new ForbiddenException('演示验证仅允许新增演示合同的批次责任');
    }
    const result: NativeResult = await callLarkJson({ operation: 'bitable.appTableRecord.batchCreate' },
      (client: Client) => client.request<NativeResult>({
        url: `/open-apis/bitable/v1/apps/${BASE_TOKEN}/tables/${READ_TABLES.responsibilities}/records/batch_create`,
        method: 'POST', params: { client_token: requestId }, data: { records: [{ fields: values }] },
      }));
    const row: BaseRow | undefined = result.data?.records?.[0];
    if (!row?.record_id) throw new BadGatewayException('保存结果不明确，请保留当前表单并重试');
    return row;
  }
  private path(key: BaseTableKey): { app_token: string; table_id: string } {
    return { app_token: BASE_TOKEN, table_id: READ_TABLES[key] };
  }
  async search(
    key: BaseTableKey,
    fields: string[],
    filter: BaseFilter,
    cursor?: string,
    pageSize = 20,
  ): Promise<RowsResult> {
    const result = await callLarkJson(
      { operation: 'bitable.appTableRecord.search' },
      (client: Client) =>
        client.bitable.appTableRecord.search({
          path: this.path(key),
          params: { page_size: pageSize, page_token: cursor || undefined },
          data: { field_names: fields, filter, automatic_fields: false },
        }),
    );
    if (!result.data || !Array.isArray(result.data.items))
      throw new BadGatewayException('项目资料返回格式异常，请联系管理员');
    return result.data;
  }
  async get(key: BaseTableKey, id: string): Promise<BaseRow | undefined> {
    return (await this.batchGet(key, [id]))[0];
  }
  private async subsystemFields() {
    const result = await callLarkJson(
      { operation: 'bitable.appTableField.list' },
      (client: Client) => client.bitable.appTableField.list({
        path: this.path('subsystems'), params: { page_size: 100 },
      }),
    );
    if (!result.data?.items || result.data.has_more)
      throw new BadGatewayException('子系统字段读取不完整，请核对正式档案结构');
    return result.data.items;
  }
  async assertSubsystemCreateSchema(): Promise<void> {
    const fields = await this.subsystemFields();
    const expected: Array<[string, number]> = [
      ['子系统编号', 1], ['子系统名称', 1], ['服务地址', 1], ['经度', 2], ['纬度', 2],
      ['车位数', 2], ['通道数', 2], ['软件系统', 3], ['创建时间', 5], ['创建人', 1], ['删除标记', 7],
    ];
    for (const [name, type] of expected) {
      const matches = fields.filter(field => field.field_name === name);
      const valid = name === '软件系统'
        ? matches[0]?.type === 3 && SOFTWARE_SYSTEM_OPTIONS.every(option => matches[0].property?.options?.some(item => item.name === option))
        : matches[0]?.type === type;
      if (matches.length !== 1 || !valid)
        throw new BadGatewayException('正式子系统字段未就绪：' + name);
    }
  }
  /** Explicit deployment operation. Never invoked by a viewer GET or by a create form. */
  async ensureOfficialSubsystemSchema(): Promise<{ created: string[] }> {
    if (!this.configured()) throw new ServiceUnavailableException('正式子系统数据访问尚未连接');
    const fields = await this.subsystemFields(), created: string[] = [];
    for (const name of ['子系统编号', '软件系统', '通道数', '车位数']) {
      const existing = fields.filter(field => field.field_name === name);
      const expectedType = name === '子系统编号' ? 1 : name === '通道数' || name === '车位数' ? 2 : 3;
      if (existing.length > 1 || (existing[0] && existing[0].type !== expectedType))
        throw new BadRequestException('已有子系统字段类型不匹配：' + name);
      if (!existing.length) {
        await callLarkJson({ operation: 'bitable.appTableField.create' },
          (client: Client) => client.bitable.appTableField.create({
            path: this.path('subsystems'), data: {
              field_name: name, type: expectedType,
              ...(name === '软件系统' ? { property: { options: SOFTWARE_SYSTEM_OPTIONS.map(option => ({ name: option })) } } : {}),
            },
          }));
        created.push(name);
      }
    }
    await this.assertSubsystemCreateSchema();
    return { created };
  }
  async assertSubsystemCombinationAvailable(projectId: string, softwareSystem: string, softwareType: string, excludeId?: string): Promise<void> {
    const page = await this.search('subsystems',
      ['子系统编号', '子系统名称', '所属项目', '软件系统', '软件类型', '演示数据', '删除标记'], {
        conjunction: 'and',
        conditions: [
          { field_name: '演示数据', operator: 'is', value: ['false'] },
          { field_name: '删除标记', operator: 'is', value: ['false'] },
          { field_name: '所属项目', operator: 'contains', value: [projectId] },
          { field_name: '软件系统', operator: 'is', value: [softwareSystem] },
          { field_name: '软件类型', operator: 'is', value: [softwareType] },
        ],
      }, undefined, 5);
    const conflict = (page.items ?? []).find((row: BaseRow) =>
      row.record_id !== excludeId &&
      row.fields['演示数据'] !== true && row.fields['删除标记'] !== true &&
      ids(row.fields['所属项目']).includes(projectId) &&
      text(row.fields['软件系统']).trim() === softwareSystem &&
      text(row.fields['软件类型']).trim() === softwareType);
    if (conflict) throw new BadRequestException(
      `同一项目下已存在「${subsystemDisplayName(softwareSystem, softwareType)}」子系统，软件系统与软件类型组合不能重复`,
    );
  }
  /** Only the approved create service may call this narrow INSERT capability. */
  async createOfficialSubsystem(values: Record<string, FieldValue>, requestId: string): Promise<BaseRow> {
    if (!this.configured()) throw new ServiceUnavailableException('正式子系统数据访问尚未连接');
    const allowed = new Set([
      '子系统编号', '业务系统名称', '子系统名称', '服务地址', '经度', '纬度',
      '通道数', '车位数', '软件系统', '软件类型', '所属项目', '解决方案标签', '备注', '实例核实状态', '演示数据', '创建时间', '创建人', '删除标记',
    ]);
    if (Object.keys(values).some(key => !allowed.has(key))) throw new BadRequestException('创建子系统包含不可写字段');
    const projectIds = ids(values['所属项目']), solution = values['解决方案标签'];
    const longitude = values['经度'] === null || values['经度'] === undefined || values['经度'] === ''
      ? null : Number(values['经度']);
    const latitude = values['纬度'] === null || values['纬度'] === undefined || values['纬度'] === ''
      ? null : Number(values['纬度']);
    const parsed = createSubsystemSchema.safeParse({
      requestId: '00000000-0000-4000-8000-000000000001', projectId: projectIds[0],
      address: values['服务地址'] ?? '', longitude, latitude,
      channelCount: values['通道数'], parkingSpaceCount: values['车位数'],
      softwareSystem: values['软件系统'], softwareType: values['软件类型'],
      solution: Array.isArray(solution) && solution.length <= 1 ? solution[0] ?? '' : null,
      note: values['备注'],
    });
    const suppliedName = text(values['子系统名称']).trim();
    if (!requestId || !parsed.success || projectIds.length !== 1 ||
      typeof values['子系统编号'] !== 'string' || !SUBSYSTEM_NUMBER_PATTERN.test(values['子系统编号']) ||
      typeof values['创建时间'] !== 'number' || !Number.isFinite(values['创建时间']) ||
      typeof values['创建人'] !== 'string' || !values['创建人'].trim() ||
      values['实例核实状态'] !== '待核实' || values['演示数据'] !== false || values['删除标记'] !== false ||
      (suppliedName && suppliedName !== parsed.data.name))
      throw new BadRequestException('正式子系统创建参数无效');
    const fields: Record<string, FieldValue> = { ...values, 子系统名称: parsed.data.name };
    const hash = createHash('sha256').update('official-subsystem:' + requestId).digest('hex');
    const clientToken = `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-a${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
    const result: NativeResult = await callLarkJson(
      { operation: 'bitable.appTableRecord.batchCreate' },
      (client: Client) => client.request<NativeResult>({
        url: `/open-apis/bitable/v1/apps/${BASE_TOKEN}/tables/${READ_TABLES.subsystems}/records/batch_create`,
        method: 'POST', params: { client_token: clientToken }, data: { records: [{ fields }] },
      }),
    );
    const row = result.data?.records?.[0];
    if (!row?.record_id) throw new BadGatewayException('子系统保存结果待核对，请保留本次表单重试');
    await this.reads.invalidateArchives();
    return row;
  }
  async updateOfficialSubsystem(id: string, values: Record<string, FieldValue>): Promise<BaseRow> {
    if (!this.configured()) throw new ServiceUnavailableException('正式子系统数据访问尚未连接');
    if (!/^rec[a-zA-Z0-9]+$/.test(id)) throw new BadRequestException('子系统标识无效');
    const allowed = new Set(['子系统名称', '通道数', '车位数', '软件系统', '软件类型', '所属项目', '服务地址', '经度', '纬度']);
    if (!Object.keys(values).length || Object.keys(values).some(key => !allowed.has(key)))
      throw new BadRequestException('编辑子系统包含不可写字段');
    const before = await this.get('subsystems', id);
    if (!before || before.record_id !== id || before.fields['演示数据'] === true)
      throw new BadRequestException('正式子系统不存在或不可编辑');
    const projectIds = ids(values['所属项目']);
    const longitude = values['经度'] === null || values['经度'] === undefined || values['经度'] === ''
      ? null : Number(values['经度']);
    const latitude = values['纬度'] === null || values['纬度'] === undefined || values['纬度'] === ''
      ? null : Number(values['纬度']);
    // Project-only transfers preserve the archive count, including missing historical values.
    const preserveCount = !Object.hasOwn(values, '通道数') && !Object.hasOwn(values, '车位数') &&
      values['软件系统'] === text(before.fields['软件系统']);
    const parsed = (preserveCount ? existingSubsystemSchema : updateSubsystemSchema).safeParse({
      projectId: projectIds[0], address: values['服务地址'] ?? '',
      longitude, latitude,
      channelCount: preserveCount ? before.fields['通道数'] : values['通道数'],
      parkingSpaceCount: preserveCount ? before.fields['车位数'] : values['车位数'],
      softwareSystem: values['软件系统'], softwareType: values['软件类型'],
    });
    if (!parsed.success || projectIds.length !== 1)
      throw new BadRequestException(parsed.success ? '请选择有效的关联项目' : parsed.error.issues[0]?.message ?? '子系统资料无效');
    const suppliedName = text(values['子系统名称']).trim();
    if (suppliedName && suppliedName !== parsed.data.name)
      throw new BadRequestException('子系统名称需由软件系统与软件类型自动生成');
    await this.assertSubsystemCombinationAvailable(parsed.data.projectId, parsed.data.softwareSystem, parsed.data.softwareType, id);
    const fields: Record<string, FieldValue> = { ...values, 子系统名称: parsed.data.name };
    const result: NativeResult = await callLarkJson(
      { operation: 'bitable.appTableRecord.update' },
      (client: Client) => client.request<NativeResult>({
        url: `/open-apis/bitable/v1/apps/${BASE_TOKEN}/tables/${READ_TABLES.subsystems}/records/${id}`,
        method: 'PUT', data: { fields },
      }),
    );
    if (result.data?.record?.record_id !== id)
      throw new BadGatewayException('子系统保存结果待核对，请刷新重试');
    await this.reads.invalidateArchives();
    const after = await this.get('subsystems', id);
    const readLongitude = after?.fields['经度'] === null || after?.fields['经度'] === undefined || after?.fields['经度'] === ''
      ? null : Number(after?.fields['经度']);
    const readLatitude = after?.fields['纬度'] === null || after?.fields['纬度'] === undefined || after?.fields['纬度'] === ''
      ? null : Number(after?.fields['纬度']);
    if (!after || text(after.fields['子系统名称']) !== parsed.data.name ||
      text(after.fields['服务地址']) !== parsed.data.address ||
      (after.fields['通道数'] ?? null) !== parsed.data.channelCount ||
      (after.fields['车位数'] ?? null) !== parsed.data.parkingSpaceCount ||
      text(after.fields['软件系统']) !== parsed.data.softwareSystem ||
      text(after.fields['软件类型']) !== parsed.data.softwareType ||
      ids(after.fields['所属项目']).length !== 1 || ids(after.fields['所属项目'])[0] !== parsed.data.projectId ||
      readLongitude !== parsed.data.longitude || readLatitude !== parsed.data.latitude)
      throw new BadGatewayException('子系统保存后回读不一致，请刷新核对');
    return after;
  }
  async deleteOfficialSubsystem(id: string): Promise<'deleted' | 'hidden'> {
    if (!this.configured()) throw new ServiceUnavailableException('正式子系统数据访问尚未连接');
    if (!/^rec[a-zA-Z0-9]+$/.test(id)) throw new BadRequestException('子系统标识无效');
    const before = await this.get('subsystems', id);
    if (!before || before.record_id !== id || before.fields['演示数据'] === true)
      throw new BadRequestException('正式子系统不存在或不可删除');
    try {
      await callLarkJson({ operation: 'bitable.appTableRecord.delete' },
        (client: Client) => client.request<NativeResult>({
          url: `/open-apis/bitable/v1/apps/${BASE_TOKEN}/tables/${READ_TABLES.subsystems}/records/${id}`,
          method: 'DELETE',
        }));
      await this.reads.invalidateArchives();
      const after = await this.get('subsystems', id);
      if (after?.record_id === id) throw new BadGatewayException('子系统删除结果待核对，请刷新重试');
      return 'deleted';
    } catch (error) {
      if (!(error instanceof LarkOpenApiException) || error.kind !== 'scope_missing') throw error;
      await callLarkJson({ operation: 'bitable.appTableRecord.update' },
        (client: Client) => client.request<NativeResult>({
          url: `/open-apis/bitable/v1/apps/${BASE_TOKEN}/tables/${READ_TABLES.subsystems}/records/${id}`,
          method: 'PUT', data: { fields: { '删除标记': true } },
        }));
      await this.reads.invalidateArchives();
      const after = await this.get('subsystems', id);
      if (!after || after.fields['删除标记'] !== true)
        throw new BadGatewayException('子系统删除标记写入后回读不一致，请刷新重试');
      return 'hidden';
    }
  }
  async batchGet(key: BaseTableKey, ids: string[]): Promise<BaseRow[]> {
    const unique: string[] = [...new Set(ids)];
    const rows: BaseRow[] = [];
    for (let offset = 0; offset < unique.length; offset += 100) {
      const result = await callLarkJson(
        { operation: 'bitable.appTableRecord.batchGet' },
        (client: Client) =>
          client.bitable.appTableRecord.batchGet({
            path: this.path(key),
            data: {
              record_ids: unique.slice(offset, offset + 100),
              automatic_fields: false,
            },
          }),
      );
      rows.push(...(result.data?.records ?? []));
    }
    return rows;
  }
  async write(
    key: EntityKey,
    values: Record<string, FieldValue | null>,
    id?: string,
    requestId?: string,
  ): Promise<BaseRow> {
    if (!this.configured())
      throw new ServiceUnavailableException(
        '数据访问尚未连接，请联系管理员完成配置',
      );
    if (!this.writesEnabled())
      throw new ForbiddenException('当前处于只读验证阶段，暂未开放保存');
    if (this.demoWritesOnly()) {
      const previous = id ? await this.get(key, id) : undefined;
      if (
        (id && previous?.fields['演示数据'] !== true) ||
        (!id && values['演示数据'] !== true) ||
        values['演示数据'] === false
      )
        throw new ForbiddenException(
          '演示验证只允许写入演示记录，正式数据禁止修改',
        );
      const merged = { ...previous?.fields, ...values };
      for (const field of definition(key).fields.filter(
        (f) => f.type === 'link',
      )) {
        const linkedIds = ids(merged[field.key]);
        const linked = await this.batchGet(field.target, linkedIds);
        if (
          linked.length !== linkedIds.length ||
          linked.some((row) => row.fields['演示数据'] !== true)
        )
          throw new ForbiddenException(
            '演示记录只能关联演示资料，禁止影响正式数据的反向关联',
          );
      }
    }
    const url: string = `/open-apis/bitable/v1/apps/${BASE_TOKEN}/tables/${TABLES[key]}/records${id ? '/' + id : '/batch_create'}`;
    // This step can follow creation of a contact with the same form request ID.
    // Separate the Base tokens while keeping retries of the relationship stable.
    let clientToken = requestId;
    if (!id && key === 'contactRelations' && requestId) {
      const hash = createHash('sha256').update('project-contact-relation:' + requestId).digest('hex');
      clientToken = `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-a${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
    }
    const result: NativeResult = await callLarkJson(
      {
        operation: id
          ? 'bitable.appTableRecord.update'
          : 'bitable.appTableRecord.batchCreate',
      },
      (client: Client) =>
        client.request<NativeResult>({
          url,
          method: id ? 'PUT' : 'POST',
          params: !id ? { client_token: clientToken } : undefined,
          data: id ? { fields: values } : { records: [{ fields: values }] },
        }),
    );
    const row: BaseRow | undefined =
      result.data?.record ?? result.data?.records?.[0];
    if (!row?.record_id)
      throw new BadGatewayException('保存结果不明确，请刷新核对后再操作');
    await this.reads.invalidateArchives();
    return row;
  }

  /**
   * Approval-driven updates are the only permitted write path for this project
   * resource. The archive viewer and work-order reader remain read-only.
   */
  async writeApprovedSubsystemParkCode(
    id: string,
    parkCode: string,
    expected: { projectId: string; name: string },
  ): Promise<{ result: 'written' | 'already' | 'conflict'; row: BaseRow; previous: string }> {
    if (!/^rec[a-zA-Z0-9]+$/.test(id) || !parkCode)
      throw new BadRequestException('正式子系统ParkCode回填参数无效');
    if (!this.configured())
      throw new ServiceUnavailableException('正式子系统数据访问尚未连接');
    if (process.env.AISERVICE_LICENSE_PARKCODE_MODE === 'disabled')
      throw new ForbiddenException('审批ParkCode自动回填已暂停');
    const before = await this.get('subsystems', id);
    if (!before || before.record_id !== id || before.fields['演示数据'] === true)
      throw new BadRequestException('授权申请关联的正式子系统不存在或不可用');
    const projects = ids(before.fields['所属项目']);
    const beforeName = text(before.fields['子系统名称']).trim() || text(before.fields['业务系统名称']).trim();
    if (!expected.projectId || projects.length !== 1 || projects[0] !== expected.projectId ||
      beforeName !== expected.name)
      throw new BadRequestException('正式子系统所属项目或名称已改变，请核实原申请关联');
    const previous = text(before.fields['业务系统parkcode']).trim();
    const previousBusinessName = text(before.fields['业务系统名称']).trim();
    if (previous) {
      if (previous === parkCode && previousBusinessName !== expected.name) {
        await callLarkJson({ operation: 'bitable.appTableRecord.update' },
          (client: Client) => client.request<NativeResult>({
            url: `/open-apis/bitable/v1/apps/${BASE_TOKEN}/tables/${READ_TABLES.subsystems}/records/${id}`,
            method: 'PUT', data: { fields: { '业务系统名称': expected.name } },
          }));
        await this.reads.invalidateArchives();
        const renamed = await this.get('subsystems', id);
        return { result: 'already', row: renamed ?? before, previous };
      }
      await this.reads.invalidateArchives();
      return { result: previous === parkCode ? 'already' : 'conflict', row: before, previous };
    }
    const result: NativeResult = await callLarkJson(
      { operation: 'bitable.appTableRecord.update' },
      (client: Client) => client.request<NativeResult>({
        url: `/open-apis/bitable/v1/apps/${BASE_TOKEN}/tables/${READ_TABLES.subsystems}/records/${id}`,
        method: 'PUT',
        data: { fields: { '业务系统parkcode': parkCode, '业务系统名称': expected.name } },
      }),
    );
    const row = result.data?.record;
    if (row?.record_id !== id) throw new BadGatewayException('正式子系统ParkCode写入结果待核对');
    await this.reads.invalidateArchives();
    const after = await this.get('subsystems', id);
    if (!after || text(after.fields['业务系统parkcode']) !== parkCode ||
      text(after.fields['业务系统名称']).trim() !== expected.name)
      throw new BadGatewayException('正式子系统ParkCode写入后回读不一致，请重试');
    return { result: 'written', row: after, previous };
  }
}
