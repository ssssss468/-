import { createHash } from 'node:crypto';
import { BadGatewayException, BadRequestException, ConflictException, Inject, Injectable } from '@nestjs/common';
import { DRIZZLE_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { eq, sql } from 'drizzle-orm';
import {
  createSubsystemSchema, normalizeSubsystemCounts, subsystemDisplayName, SOFTWARE_SYSTEM_OPTIONS, SOFTWARE_TYPES_BY_SYSTEM, SOLUTION_OPTIONS,
  type SubsystemCreateOptions, type SubsystemCreateResult, type ValidCreateSubsystemRequest,
} from '@shared/subsystem-management';
import type { ListQuery } from '@shared/api.interface';
import { BaseRepository, type RowsResult } from './base.repository';
import { TtlCache } from '../../common/ttl-cache';
import { dateTime, ids, numberField, projectRow, text, type BaseRow } from './base-value';
import { SUBSYSTEM_FIELDS } from './project-resource-values';
import { projectAddressInfo } from './subsystem-project';
import { SubsystemNumberService } from './subsystem-number.service';
import { sysParam } from '../delivery/legacy/database/schema';
import { z } from 'zod';

interface CreateJob {
  hash: string;
  number: string;
  recordId?: string;
  requestId: string;
}
@Injectable()
export class SubsystemCreateService {
  private readonly projectOptionsCache = new TtlCache<RowsResult>(60_000);
  constructor(
    private readonly base: BaseRepository,
    private readonly numbers: SubsystemNumberService,
    @Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase,
  ) {}

  async reserveHistorical(input: unknown, actorId: string) {
    const parsed = z.object({ recordIds: z.array(z.string().regex(/^rec[a-zA-Z0-9]+$/)).min(1).max(100) }).strict().safeParse(input);
    if (!actorId || !parsed.success) throw new BadRequestException('历史子系统编号预留参数无效');
    const recordIds = [...new Set(parsed.data.recordIds)];
    const rows = await this.base.batchGet('subsystems', recordIds);
    if (rows.length !== recordIds.length || rows.some(row => row.fields['演示数据'] === true))
      throw new BadRequestException('历史子系统必须存在且为正式记录');
    const numbers: Record<string, string> = {};
    const missing: string[] = [];
    for (const id of recordIds) {
      const current = text(rows.find(row => row.record_id === id)?.fields['子系统编号']).trim();
      if (current) {
        if (!/^SYS-\d{6}-\d{6,}$/.test(current)) throw new ConflictException('历史子系统已有非规范编号，请先核对');
        numbers[id] = current;
      } else missing.push(id);
    }
    if (missing.length) {
      const reserved = await this.numbers.reserveMany(missing.map(id => 'history:' + id), actorId);
      for (const id of missing) numbers[id] = reserved['history:' + id];
    }
    return { numbers };
  }

  async warmOptions(): Promise<void> {
    await this.options({});
  }

  async options(query: ListQuery): Promise<SubsystemCreateOptions> {
    const filter = {
      conjunction: 'and' as const,
      conditions: [
        { field_name: '演示数据', operator: 'is' as const, value: ['false'] },
        ...(query.search?.trim() ? [{ field_name: '项目名称', operator: 'contains' as const, value: [query.search.trim()] }] : []),
      ],
    };
    const page = await this.projectOptionsCache.get(query, () => this.base.search('projects',
      ['项目名称', '项目编号', '详细地址', '签到经度', '签到纬度', '定位', '演示数据'], filter, query.cursor, 50));
    return {
      projects: (page.items ?? []).filter(row => row.record_id && row.fields['演示数据'] !== true).map(row => {
        const info = projectAddressInfo(row);
        return {
          id: row.record_id!, name: text(row.fields['项目名称']) || '项目名称待补充',
          number: text(row.fields['项目编号']),
          address: info.address, longitude: info.longitude, latitude: info.latitude,
        };
      }),
      hasMore: Boolean(page.has_more), nextCursor: page.has_more ? page.page_token : undefined,
      softwareSystems: SOFTWARE_SYSTEM_OPTIONS, softwareTypes: SOFTWARE_TYPES_BY_SYSTEM,
      solutions: SOLUTION_OPTIONS, readOnly: false,
    };
  }
  private result(row: BaseRow, body: ValidCreateSubsystemRequest, number: string, reused: boolean, projectName: string): SubsystemCreateResult {
    const record = projectRow(row, {
      nameField: '子系统名称',
      fields: [...SUBSYSTEM_FIELDS, { key: '所属项目', label: '所属项目', type: 'link', target: 'projects', multiple: true }],
    });
    record.name = text(row.fields['子系统名称']).trim() || text(row.fields['业务系统名称']).trim() || number;
    record.values['子系统名称'] = record.name;
    record.values['经度'] = numberField(row.fields['经度']);
    record.values['纬度'] = numberField(row.fields['纬度']);
    record.values['车位数'] = numberField(row.fields['车位数']);
    record.values['创建时间'] = dateTime(row.fields['创建时间']);
    record.values['创建人'] = text(row.fields['创建人']).trim();
    record.labels['所属项目'] = [projectName];
    return { requestId: body.requestId, number, record, reused };
  }
  private verify(row: BaseRow | undefined, body: ValidCreateSubsystemRequest, number: string, strict: boolean): BaseRow {
    if (!row?.record_id || text(row.fields['子系统编号']) !== number ||
      row.fields['演示数据'] === true || ids(row.fields['所属项目']).length !== 1 ||
      ids(row.fields['所属项目'])[0] !== body.projectId ||
      text(row.fields['软件系统']) !== body.softwareSystem || text(row.fields['软件类型']) !== body.softwareType) {
      throw new BadGatewayException('子系统创建结果待核对，请保留本次表单重试');
    }
    if (strict) {
      const rawSolution = row.fields['解决方案标签'];
      const solution = Array.isArray(rawSolution) ? rawSolution.map(text) : text(rawSolution) ? [text(rawSolution)] : [];
      const longitude = row.fields['经度'] === null || row.fields['经度'] === undefined || row.fields['经度'] === ''
        ? null : Number(row.fields['经度']);
      const latitude = row.fields['纬度'] === null || row.fields['纬度'] === undefined || row.fields['纬度'] === ''
        ? null : Number(row.fields['纬度']);
      if ((row.fields['通道数'] ?? null) !== body.channelCount ||
        (row.fields['车位数'] ?? null) !== body.parkingSpaceCount || text(row.fields['子系统名称']) !== body.name ||
        text(row.fields['服务地址']) !== body.address ||
        longitude !== body.longitude || latitude !== body.latitude ||
        text(row.fields['业务系统parkcode']) || text(row.fields['授权有效期']) ||
        text(row.fields['业务系统名称']) ||
        JSON.stringify(solution) !== JSON.stringify(body.solution ? [body.solution] : []) ||
        text(row.fields['实例核实状态']) !== '待核实') {
        throw new BadGatewayException('子系统创建资料与回读不一致，请保留本次表单核对');
      }
    }
    return row;
  }
  private async assertCombinationAvailable(projectId: string, softwareSystem: string, softwareType: string): Promise<void> {
    const page = await this.base.search('subsystems',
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
    const conflict = (page.items ?? []).some((row: BaseRow) =>
      row.fields['演示数据'] !== true && row.fields['删除标记'] !== true &&
      ids(row.fields['所属项目']).includes(projectId) &&
      text(row.fields['软件系统']).trim() === softwareSystem &&
      text(row.fields['软件类型']).trim() === softwareType);
    if (conflict) throw new BadRequestException(
      `同一项目下已存在「${subsystemDisplayName(softwareSystem, softwareType)}」子系统，软件系统与软件类型组合不能重复`,
    );
  }
  private async availableNumber(identity: string, actorId: string): Promise<string> {
    let number = await this.numbers.reserve('create:' + identity, actorId);
    for (let attempt = 0; attempt < 5; attempt++) {
      const found = await this.base.search('subsystems', ['子系统编号'], {
        conjunction: 'and', conditions: [{ field_name: '子系统编号', operator: 'is', value: [number] }],
      }, undefined, 2);
      if (!found.items?.length) return number;
      number = await this.numbers.reserve(`create:${identity}:skip:${attempt}`, actorId);
    }
    throw new ConflictException('子系统编号连续冲突，请稍后重试');
  }
  async create(input: unknown, actorId: string, actorName?: string): Promise<SubsystemCreateResult> {
    const parsed = createSubsystemSchema.safeParse(input);
    if (!parsed.success) throw new BadRequestException(parsed.error.issues.map(issue => issue.message).join('；'));
    if (!actorId) throw new BadRequestException('缺少当前操作人');
    const body = parsed.data;
    const project = await this.base.get('projects', body.projectId);
    if (!project || project.record_id !== body.projectId || project.fields['演示数据'] === true)
      throw new BadRequestException('请选择存在的正式项目');
    const projectInfo = projectAddressInfo(project);
    const address = body.address || projectInfo.address;
    const hasBodyCoords = body.longitude !== null && body.latitude !== null;
    const longitude = hasBodyCoords ? body.longitude : projectInfo.longitude;
    const latitude = hasBodyCoords ? body.latitude : projectInfo.latitude;
    const counts = normalizeSubsystemCounts(body.softwareSystem, body);
    const effective: ValidCreateSubsystemRequest = { ...body, ...counts, address, longitude, latitude };
    await this.base.assertSubsystemCreateSchema();
    const identity = actorId + ':' + body.requestId;
    const key = 'subsystem-create:v1:' + createHash('sha256').update(identity).digest('hex');
    const hash = createHash('sha256').update(JSON.stringify({
      projectId: body.projectId, name: body.name, address, longitude, latitude,
      ...(counts.channelCount == null ? {} : { channelCount: counts.channelCount }),
      ...(counts.parkingSpaceCount == null ? {} : { parkingSpaceCount: counts.parkingSpaceCount }),
      softwareSystem: body.softwareSystem, softwareType: body.softwareType,
      solution: body.solution, note: body.note,
    })).digest('hex');
    const [existingJobRow] = await this.db.select().from(sysParam).where(eq(sysParam.paramKey, key)).limit(1);
    let number: string;
    if (existingJobRow) {
      const existingJob = JSON.parse(existingJobRow.paramValue) as CreateJob;
      if (existingJob.hash !== hash) throw new ConflictException('本次提交内容已经改变，请取消后重新创建');
      number = existingJob.number;
    } else {
      number = await this.availableNumber(identity, actorId);
    }
    // Commit the request payload before making the external request. An uncertain external
    // result therefore keeps both its number and its payload bound to the original request.
    await this.db.transaction(async transaction => {
      await transaction.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${key}))::text AS locked`);
      const [row] = await transaction.select().from(sysParam).where(eq(sysParam.paramKey, key)).limit(1);
      if (row && (JSON.parse(row.paramValue) as CreateJob).hash !== hash)
        throw new ConflictException('本次提交内容已经改变，请取消后重新创建');
      if (!row) await transaction.insert(sysParam).values({
        paramKey: key, paramValue: JSON.stringify({ hash, number, requestId: body.requestId } satisfies CreateJob),
        createdBy: actorId,
      });
    });
    return this.db.transaction(async transaction => {
      await transaction.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${key}))::text AS locked`);
      const [saved] = await transaction.select().from(sysParam).where(eq(sysParam.paramKey, key)).limit(1);
      const job = JSON.parse(saved.paramValue) as CreateJob;
      if (job.hash !== hash) throw new ConflictException('本次提交内容已经改变，请重新创建');
      let row: BaseRow | undefined;
      if (job.recordId) row = await this.base.get('subsystems', job.recordId);
      else {
        const found = await this.base.search('subsystems', SUBSYSTEM_FIELDS.map(field => field.key).concat('所属项目'), {
          conjunction: 'and', conditions: [{ field_name: '子系统编号', operator: 'is', value: [number] }],
        }, undefined, 2);
        if ((found.items?.length ?? 0) > 1) throw new ConflictException('子系统编号重复，请联系管理员核对');
        row = found.items?.[0];
      }
      const reused = Boolean(row);
      if (!row) {
        const combination = `subsystem-combination:${body.projectId}:${body.softwareSystem}:${body.softwareType}`;
        await transaction.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${combination}))::text AS locked`);
        await this.assertCombinationAvailable(body.projectId, body.softwareSystem, body.softwareType);
        row = await this.base.createOfficialSubsystem({
          子系统编号: number, 子系统名称: body.name, 服务地址: address,
          经度: longitude, 纬度: latitude,
          通道数: counts.channelCount, 车位数: counts.parkingSpaceCount,
          软件系统: body.softwareSystem, 软件类型: body.softwareType,
          所属项目: [body.projectId], 解决方案标签: body.solution ? [body.solution] : [],
          备注: body.note, 实例核实状态: '待核实', 演示数据: false, 删除标记: false,
          创建时间: Date.now(), 创建人: (actorName || actorId).trim(),
        }, identity);
      }
      if (!row) throw new BadGatewayException('子系统创建结果待核对，请保留本次表单重试');
      // A recovered row may already have valid verification/authorization updates.
      // Only a row just inserted in this attempt must still have creation defaults.
      row = this.verify(await this.base.get('subsystems', row.record_id!), effective, number, !reused);
      job.recordId = row.record_id;
      await transaction.update(sysParam).set({
        paramValue: JSON.stringify(job), updatedBy: actorId, updatedAt: new Date(),
      }).where(eq(sysParam.paramKey, key));
      await this.base.reads.invalidateArchives();
      return this.result(row, body, number, reused, text(project.fields['项目名称']));
    });
  }
}
