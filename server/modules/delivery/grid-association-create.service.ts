import {
  BadGatewayException, BadRequestException, ConflictException, ForbiddenException,
  Inject, Injectable, ServiceUnavailableException,
} from '@nestjs/common';
import { DRIZZLE_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { and, eq } from 'drizzle-orm';
import { createHash } from 'node:crypto';
import type { Client } from '@larksuiteoapi/node-sdk';
import type { FieldValue } from '@shared/api.interface';
import {
  gridProjectCreateSchema, gridSubsystemCreateSchema, legacyGridSubsystemCreateSchema,
  type GridCreatedRecord, type GridCreateOptions, type GridSubsystemCreateResult,
} from '@shared/grid-association-create';
import {
  SOFTWARE_SYSTEM_OPTIONS, SOFTWARE_TYPES_BY_SYSTEM, SOLUTION_OPTIONS,
  type SubsystemCreateOptions, type ValidCreateSubsystemRequest,
} from '@shared/subsystem-management';
import { callLarkJson } from '../../common/lark-openapi';
import { BaseRepository } from '../service-center/base.repository';
import { PgDirectoryService } from '../service-center/pg-directory.service';
import { ProjectSetupService } from '../service-center/project-setup.service';
import { SubsystemCreateService } from '../service-center/subsystem-create.service';
import { projectAddressInfo } from '../service-center/subsystem-project';
import { BASE_TOKEN, TABLES, definition } from '../service-center/service-center.config';
import { ids, text, validateValues, type BaseRow } from '../service-center/base-value';
import { ProjectAssociationService } from './project-association.service';
import { SubsystemAssociationService } from './legacy/modules/ticket/subsystem-association.service';
import { serviceProject, sysParam, ticket, ticketLog } from './legacy/database/schema';

const subsystemTable = 'tbloAMJfYOKuXrxI';
type Kind = 'projects' | 'subsystems';
type NativeField = { field_name: string; type: number; property?: { options?: { name?: string }[] } | null };
type FieldsResult = { code?: number; data?: { items?: NativeField[]; has_more?: boolean } };
type CreateResult = { code?: number; data?: { records?: BaseRow[] } };
type CreationState = { fingerprint: string; kind: Kind; writeAttempted?: boolean; recordId?: string };

@Injectable()
export class GridAssociationCreateService {
  constructor(
    @Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase,
    private readonly base: BaseRepository,
    private readonly directory: PgDirectoryService,
    private readonly projectSetup: ProjectSetupService,
    private readonly association: ProjectAssociationService,
    private readonly subsystems: SubsystemAssociationService,
    private readonly subsystemCreate: SubsystemCreateService,
  ) {}

  private async scope(id: string, user: string, roles: string[], revision?: number) {
    const context = await this.association.archiveCreationContext(id, user, roles);
    const row = context.row;
    if (!['pending_project', 'pending_dispatch', 'pending_construction', 'in_progress', 'pending_internal_acceptance', 'pending_subsystem',
      'pending_debug_approval', 'pending_debugging', 'pending_accept', 'accepted', 'appointed'].includes(row.status))
      throw new ForbiddenException('当前阶段不允许新建关联档案');
    if (row.currentNode === 'debugging' && !['pending_subsystem', 'pending_debug_approval', 'pending_debugging', 'pending_accept', 'accepted', 'appointed'].includes(row.status))
      throw new ForbiddenException('调试已经开始，不能继续新建关联档案');
    if (revision !== undefined && (row.deliveryRevision ?? 0) !== revision)
      throw new ConflictException('工单已更新，请刷新后重试；已创建档案仍会保留');
    const gridIds = context.gridScoped
      ? ((await this.association.scopeGridReferences(id, user, roles)) ??
        await this.association.gridReferences(id, user, roles))
      : [];
    if (context.gridScoped && !gridIds.length) throw new ConflictException('未读取到本人管理的正式网格');
    return { row, gridIds, gridScoped: context.gridScoped };
  }

  async resolveProjectAddress(id: string, address: string, user: string, roles: string[]) {
    const { gridIds, gridScoped } = await this.scope(id, user, roles);
    const resolved = await this.projectSetup.resolve(String(address ?? '').trim(), false);
    return { ...resolved, inGrid: gridScoped
      ? Boolean(resolved.gridId && gridIds.includes(resolved.gridId))
      : Boolean(resolved.gridId) };
  }

  private async tableFields(kind: Kind) {
    if (!this.base.configured()) throw new ServiceUnavailableException('正式档案应用访问尚未配置');
    const table = kind === 'projects' ? TABLES.projects : subsystemTable;
    const result: FieldsResult = await callLarkJson({ operation: 'bitable.appTableField.list' },
      (client: Client) => client.request<FieldsResult>({
        url: `/open-apis/bitable/v1/apps/${BASE_TOKEN}/tables/${table}/fields`,
        method: 'GET', params: { page_size: 100 },
      }));
    if (!result.data?.items || result.data.has_more)
      throw new BadGatewayException('正式档案字段读取不完整，请稍后重试');
    return result.data.items;
  }

  async options(id: string, user: string, roles: string[], kind = 'subsystem', projectId?: string): Promise<GridCreateOptions | SubsystemCreateOptions> {
    if (!['project', 'subsystem'].includes(kind)) throw new BadRequestException('创建类型无效');
    if (kind === 'subsystem') {
      const { project } = await this.subsystemContext(id, user, roles, undefined, projectId);
      await this.base.assertSubsystemCreateSchema();
      const info = projectAddressInfo(project);
      return {
        projects: [{
          id: project.record_id!, name: text(project.fields['项目名称']), number: text(project.fields['项目编号']),
          address: info.address, longitude: info.longitude, latitude: info.latitude,
        }],
        hasMore: false, softwareSystems: SOFTWARE_SYSTEM_OPTIONS, softwareTypes: SOFTWARE_TYPES_BY_SYSTEM,
        solutions: SOLUTION_OPTIONS, readOnly: false,
        // Keep already-open older pages readable while their create requests switch to recovery only.
        solutionOptions: [...SOLUTION_OPTIONS], softwareTypeInput: 'text', projectFields: [], providers: [], staff: [],
      };
    }
    await this.scope(id, user, roles);
    const fields = await this.tableFields('projects');
    this.checkFields(fields, { 项目名称: 1, 详细地址: 1, 所属服务网格: 21, 接单责任归属: 3, 演示数据: 7 });
    return {
      solutionOptions: [],
      softwareTypeInput: 'text',
      projectFields: definition('projects').fields.filter(field => !field.readOnly).map(field => field.key),
      providers: kind === 'project' ? (await this.candidates('providers')).map(row => ({ id: row.record_id, name: text(row.fields['服务商名称']) })) : [],
      staff: kind === 'project' ? (await this.candidates('staff')).map(row => ({ id: row.record_id, name: text(row.fields['姓名']), providerIds: ids(row.fields['所属服务商']) })) : [],
    };
  }

  private async subsystemPermission(id: string, user: string, roles: string[]) {
    const permission = await this.subsystems.preparationPermission(id, user,
      roles.some(role => ['aiservice_admin', 'delivery_manager'].includes(role)));
    if (!permission.canEdit) throw new ForbiddenException(permission.lockedReason || '当前阶段不允许创建子系统');
  }

  private async candidates(kind: 'providers' | 'staff') {
    const rows: BaseRow[] = [], seen = new Set<string>();
    let cursor: string | undefined;
    do {
      const page = await this.base.search(kind,
        kind === 'providers' ? ['服务商名称', '准入状态', '演示数据'] : ['姓名', '状态', '所属服务商', '演示数据'],
        { conjunction: 'and', conditions: [{ field_name: '演示数据', operator: 'is', value: ['false'] }] }, cursor, 500);
      rows.push(...page.items || []);
      if (!page.has_more) break;
      if (!page.page_token || seen.has(page.page_token) || rows.length >= 5000)
        throw new ConflictException('正式人员资料读取不完整，请稍后重试');
      seen.add(page.page_token);
      cursor = page.page_token;
    } while (cursor);
    return rows.filter(row => kind === 'providers' ? text(row.fields['准入状态']) !== '暂停合作' : text(row.fields['状态']) === '在岗');
  }

  private checkFields(fields: NativeField[], expected: Record<string, number | number[]>) {
    for (const [name, type] of Object.entries(expected)) {
      const found = fields.find(field => field.field_name === name);
      if (!found || !(Array.isArray(type) ? type : [type]).includes(found.type))
        throw new ConflictException('正式档案字段已变化，请管理员核实：' + name);
    }
  }

  private async recoverableRequest<T>(kind: Kind, id: string, requestId: string, execute: () => Promise<T>) {
    try {
      return await execute();
    } catch (error) {
      let mayExist = true;
      try {
        const [stored] = await this.db.select().from(sysParam)
          .where(eq(sysParam.paramKey, `delivery-grid-create:${id}:${kind}:${requestId}`));
        const state = stored ? JSON.parse(stored.paramValue) as CreationState : null;
        mayExist = Boolean(state?.writeAttempted || state?.recordId);
      } catch {}
      if (!mayExist) throw error;
      throw new BadGatewayException({
        message: '正式档案创建或恢复结果待核实，请保留本次请求并重试恢复，勿重新新建',
        creationMayExist: true,
      }, { cause: error });
    }
  }

  private async create(kind: Kind, id: string, requestId: string, payload: Record<string, FieldValue>, user: string) {
    if (process.env.AISERVICE_GRID_ASSOCIATION_CREATE_MODE === 'disabled')
      throw new ForbiddenException('工单内正式档案创建已暂停');
    const fingerprint = createHash('sha256').update(JSON.stringify(payload)).digest('hex');
    const key = `delivery-grid-create:${id}:${kind}:${requestId}`;
    await this.db.insert(sysParam).values({
      paramKey: key, paramValue: JSON.stringify({ fingerprint, kind }), createdBy: user,
    }).onConflictDoNothing();
    const [stored] = await this.db.select().from(sysParam).where(eq(sysParam.paramKey, key));
    const state = JSON.parse(stored.paramValue) as CreationState;
    if (state.fingerprint !== fingerprint || state.kind !== kind)
      throw new ConflictException('创建请求内容已变化，请重新打开新建表单');
    if (state.recordId) {
      const recovered = await this.base.get(kind, state.recordId);
      if (!recovered) throw new ConflictException('此前已创建的正式档案暂不可读，请保留请求并联系管理员核实');
      return recovered;
    }
    const attemptedValue = JSON.stringify({ ...state, writeAttempted: true });
    await this.db.update(sysParam).set({
      paramValue: attemptedValue, updatedBy: user, updatedAt: new Date(),
    }).where(and(eq(sysParam.paramKey, key), eq(sysParam.paramValue, stored.paramValue))).returning({ id: sysParam.id });
    const digest = createHash('sha256').update(key).digest('hex');
    const clientToken = `${digest.slice(0, 8)}-${digest.slice(8, 12)}-4${digest.slice(13, 16)}-a${digest.slice(17, 20)}-${digest.slice(20, 32)}`;
    const table = kind === 'projects' ? TABLES.projects : subsystemTable;
    const result: CreateResult = await callLarkJson({ operation: 'bitable.appTableRecord.batchCreate' },
      (client: Client) => client.request<CreateResult>({
        url: `/open-apis/bitable/v1/apps/${BASE_TOKEN}/tables/${table}/records/batch_create`,
        method: 'POST', params: { client_token: clientToken }, data: { records: [{ fields: payload }] },
      }));
    const created = result.data?.records?.[0];
    if (!created?.record_id) throw new BadGatewayException('创建结果待核实，请保留当前表单并重试，不要另开新建');
    await this.db.transaction(async tx => {
      const updated = await tx.update(sysParam).set({
        paramValue: JSON.stringify({ ...state, writeAttempted: true, recordId: created.record_id }), updatedBy: user, updatedAt: new Date(),
      }).where(and(eq(sysParam.paramKey, key), eq(sysParam.paramValue, attemptedValue))).returning({ id: sysParam.id });
      if (updated.length) await tx.insert(ticketLog).values({
        ticketId: id, action: 'grid_association_archive_created', operator: user,
        content: JSON.stringify({ kind, recordId: created.record_id, requestId,
          summary: '网格关联办理新建正式' + (kind === 'projects' ? '项目' : '子系统') + '，待明确保存工单关联' }),
      });
    });
    await this.base.reads.invalidateArchives();
    const saved = await this.base.get(kind, created.record_id);
    if (!saved) throw new BadGatewayException('正式档案已创建但回读失败，请重试恢复已创建档案');
    return saved;
  }

  async createProject(id: string, input: unknown, user: string, roles: string[]): Promise<GridCreatedRecord> {
    const parsed = gridProjectCreateSchema.safeParse(input);
    if (!parsed.success) throw new BadRequestException(parsed.error.issues[0]?.message || '项目资料格式错误');
    return this.recoverableRequest('projects', id, parsed.data.requestId, () => this.performProject(id, input, user, roles));
  }

  private async performProject(id: string, input: unknown, user: string, roles: string[]): Promise<GridCreatedRecord> {
    const parsed = gridProjectCreateSchema.safeParse(input);
    if (!parsed.success) throw new BadRequestException(parsed.error.issues[0]?.message || '项目资料格式错误');
    const body = parsed.data, context = await this.scope(id, user, roles, body.revision);
    if (context.row.projectId) {
      const [previous] = await this.db.select().from(sysParam)
        .where(eq(sysParam.paramKey, `delivery-grid-create:${id}:projects:${body.requestId}`));
      if (!previous || !(JSON.parse(previous.paramValue) as CreationState).recordId)
        throw new ConflictException('工单已关联项目，不能继续新建其他项目；此前已创建档案可按原请求恢复');
    }
    let values: Record<string, FieldValue>;
    try { values = validateValues(definition('projects'), body.values, true); }
    catch (error) { throw new BadRequestException(error instanceof Error ? error.message : '项目资料格式错误'); }
    await this.projectSetup.prepare(values, undefined, false);
    if (values['接单责任归属'] === '服务商负责') {
      const personId = ids(values['项目指定接单负责人'])[0], providerId = ids(values['售后负责经销商'])[0];
      const person = personId
        ? (await this.directory.resolveStaffLinks([personId])).get(personId) : undefined;
      const providerPgId: string | undefined = providerId
        ? await this.directory.providerIdByLink(providerId) : undefined;
      if (!person || !person.active || !providerPgId || person.providerId !== providerPgId)
        throw new BadRequestException('项目指定接单负责人必须是在岗且属于该经销商的人员');
    }
    if (context.gridScoped && (ids(values['所属服务网格']).length !== 1 || !context.gridIds.includes(ids(values['所属服务网格'])[0])))
      throw new ForbiddenException('新项目地址必须属于本人管理的网格');
    const metadata = await this.tableFields('projects');
    const projectTypes: Record<string, number | number[]> = {
      项目名称: 1, 详细地址: 1, 所属服务网格: 21, 接单责任归属: 3, 演示数据: 7, 建档来源: 3,
      售后负责经销商: [18, 21], 项目指定接单负责人: [18, 21], 备注: 1, 省: 1, 市: 1, '区／县': 1,
    };
    this.checkFields(metadata, Object.fromEntries([...Object.keys(values), '建档来源', '演示数据']
      .map(name => [name, projectTypes[name] || []])));
    if (!metadata.find(field => field.field_name === '建档来源')?.property?.options?.some(option => option.name === '交付工单'))
      throw new ConflictException('正式项目建档来源缺少交付工单选项，请管理员核实');
    await this.scope(id, user, roles, body.revision);
    const row = await this.create('projects', id, body.requestId, { ...values, 建档来源: '交付工单', 演示数据: false }, user);
    if (context.gridScoped && !ids(row.fields['所属服务网格']).some(gridId => context.gridIds.includes(gridId)))
      throw new ConflictException('已创建项目的网格回读不一致，请联系管理员核实');
    return { id: row.record_id, recordId: row.record_id, name: text(row.fields['项目名称']), address: text(row.fields['详细地址']) };
  }

  async createSubsystem(id: string, input: unknown, user: string, roles: string[], actorName?: string): Promise<GridCreatedRecord | GridSubsystemCreateResult> {
    const parsed = gridSubsystemCreateSchema.safeParse(input);
    if (parsed.success) return this.recoverableRequest('subsystems', id, parsed.data.requestId,
      () => this.performSubsystem(id, parsed.data, user, roles, actorName));
    const legacy = legacyGridSubsystemCreateSchema.safeParse(input);
    if (legacy.success) return this.recoverableRequest('subsystems', id, legacy.data.requestId,
      () => this.recoverLegacySubsystem(id, legacy.data, user, roles));
    throw new BadRequestException(parsed.error.issues[0]?.message || '子系统资料格式错误');
  }

  private async subsystemTargetProject(
    id: string,
    row: typeof ticket.$inferSelect,
    mappedRecordId: string,
    projectId: string | undefined,
    user: string,
    roles: string[],
  ): Promise<string> {
    const requested = (projectId ?? '').trim();
    if (!requested || requested === mappedRecordId) return mappedRecordId;
    if (!/^rec[a-zA-Z0-9]+$/.test(requested))
      throw new BadRequestException('所选项目无效，请刷新后重试');
    const permission = await this.association.changePermission(row, user, roles);
    if (!permission.permitted) throw new ForbiddenException(permission.reason || '无权变更项目');
    const scopeReferences = await this.association.scopeGridReferences(id, user, roles);
    const [target] = await this.base.batchGet('projects', [requested]);
    if (!target || !text(target.fields['项目名称']) || target.fields['演示数据'] === true)
      throw new ForbiddenException('只能关联本人负责网格内的正式项目');
    const projectGrids = ids(target.fields['所属服务网格']);
    if (scopeReferences !== null && scopeReferences.length > 0 &&
      (projectGrids.length !== 1 || !scopeReferences.includes(projectGrids[0])))
      throw new ForbiddenException('只能关联本人负责网格内的正式项目');
    return requested;
  }

  private async subsystemContext(id: string, user: string, roles: string[], revision?: number, projectId?: string) {
    const manager = roles.some(role => ['aiservice_admin', 'delivery_manager'].includes(role));
    let row: typeof ticket.$inferSelect;
    let gridIds: string[] = [];
    try {
      const context = await this.scope(id, user, roles, revision);
      row = context.row;
      gridIds = context.gridIds;
    } catch (error) {
      if (!(error instanceof ForbiddenException)) throw error;
      const prepared = await this.subsystems.creationContext(id, user, manager, revision);
      row = prepared.row;
    }
    await this.subsystemPermission(id, user, roles);
    if (!row.projectId) {
      const requested = (projectId ?? '').trim();
      if (!requested || !/^rec[a-zA-Z0-9]+$/.test(requested))
        throw new BadRequestException('请先选择关联项目，再创建子系统');
      const project = await this.base.get('projects', requested);
      if (!project || project.record_id !== requested || project.fields['演示数据'] === true)
        throw new ForbiddenException('只能在本人负责网格内的正式项目下创建子系统');
      if (gridIds.length) {
        await this.association.assertGridProject(id, user, roles, project);
      } else {
        const scopeReferences = await this.association.scopeGridReferences(id, user, roles);
        const projectGrids = ids(project.fields['所属服务网格']);
        if (scopeReferences !== null && scopeReferences.length > 0 &&
          (projectGrids.length !== 1 || !scopeReferences.includes(projectGrids[0])))
          throw new ForbiddenException('只能关联本人负责网格内的正式项目');
      }
      return { row, gridIds, project };
    }
    const [mapped] = await this.db.select().from(serviceProject)
      .where(eq(serviceProject.id, row.projectId));
    const recordIds = [...new Set([mapped?.source?.replace(/^target_base:/, ''), mapped?.projectNo?.replace(/^BASE-/, '')]
      .filter((value): value is string => Boolean(value && /^rec[a-zA-Z0-9]+$/.test(value))))];
    if (recordIds.length !== 1)
      throw new ConflictException('工单当前关联项目档案映射不唯一，请刷新后重试');
    const targetRecordId = await this.subsystemTargetProject(id, row, recordIds[0], projectId, user, roles);
    const project = await this.base.get('projects', targetRecordId);
    if (!project || project.record_id !== targetRecordId || project.fields['演示数据'] === true)
      throw new ForbiddenException('只能在本人网格内的正式项目下创建子系统');
    if (gridIds.length) await this.association.assertGridProject(id, user, roles, project);
    return { row, gridIds, project };
  }

  private async performSubsystem(id: string, body: Omit<ValidCreateSubsystemRequest, 'name'> & { revision: number; name?: string }, user: string, roles: string[], actorName?: string): Promise<GridSubsystemCreateResult> {
    const { revision, name: _generatedName, ...values } = body;
    await this.subsystemContext(id, user, roles, revision, body.projectId);
    if (process.env.AISERVICE_GRID_ASSOCIATION_CREATE_MODE === 'disabled')
      throw new ForbiddenException('工单内正式档案创建已暂停');
    await this.base.assertSubsystemCreateSchema();
    const key = `delivery-grid-create:${id}:subsystems:${body.requestId}`;
    const fingerprint = createHash('sha256').update(JSON.stringify(values)).digest('hex');
    await this.db.insert(sysParam).values({
      paramKey: key, paramValue: JSON.stringify({ fingerprint, kind: 'subsystems' }), createdBy: user,
    }).onConflictDoNothing();
    const [stored] = await this.db.select().from(sysParam).where(eq(sysParam.paramKey, key));
    const state = JSON.parse(stored.paramValue) as CreationState;
    if (state.fingerprint !== fingerprint || state.kind !== 'subsystems')
      throw new ConflictException('创建请求内容已变化，请保留原请求核对结果');
    await this.subsystemContext(id, user, roles, revision, body.projectId);
    const attemptedValue = JSON.stringify({ ...state, writeAttempted: true });
    await this.db.update(sysParam).set({ paramValue: attemptedValue, updatedBy: user, updatedAt: new Date() })
      .where(and(eq(sysParam.paramKey, key), eq(sysParam.paramValue, stored.paramValue))).returning({ id: sysParam.id });
    // Ownership may change during recovery. The durable creation identity belongs to the original request.
    const requestActor = stored.createdBy || user;
    const result = await this.subsystemCreate.create(values, requestActor,
      requestActor === user ? actorName : undefined);
    await this.db.transaction(async transaction => {
      const updated = await transaction.update(sysParam).set({
        paramValue: JSON.stringify({ ...state, writeAttempted: true, recordId: result.record.id }), updatedBy: user, updatedAt: new Date(),
      }).where(and(eq(sysParam.paramKey, key), eq(sysParam.paramValue, attemptedValue))).returning({ id: sysParam.id });
      if (updated.length && !state.recordId) await transaction.insert(ticketLog).values({
        ticketId: id, action: 'grid_association_archive_created', operator: user,
        content: JSON.stringify({ kind: 'subsystems', recordId: result.record.id, requestId: body.requestId,
          number: result.number, summary: '网格关联办理新建正式子系统，待明确保存工单关联' }),
      });
    });
    return {
      ...result, id: `base:${result.record.id}`, recordId: result.record.id, name: result.record.name || result.number,
      softwareSystem: String(result.record.values['软件系统'] ?? ''), softwareType: String(result.record.values['软件类型'] ?? ''),
      parkcode: String(result.record.values['业务系统parkcode'] ?? '') || null,
    };
  }

  private async recoverLegacySubsystem(id: string, body: ReturnType<typeof legacyGridSubsystemCreateSchema.parse>, user: string, roles: string[]): Promise<GridCreatedRecord> {
    await this.subsystemContext(id, user, roles, body.revision, body.projectRecordId);
    const [stored] = await this.db.select().from(sysParam)
      .where(eq(sysParam.paramKey, `delivery-grid-create:${id}:subsystems:${body.requestId}`));
    if (!stored) throw new BadRequestException('子系统创建表单已更新，本次旧请求尚未创建，请刷新后使用新版表单');
    const state = JSON.parse(stored.paramValue) as CreationState;
    const values = {
      业务系统名称: body.name, 软件类型: body.softwareType, 所属项目: [body.projectRecordId],
      解决方案标签: body.solutionTags, 实例核实状态: '待核实', 演示数据: false, 备注: body.remark,
    };
    if (state.kind !== 'subsystems' || state.fingerprint !== createHash('sha256').update(JSON.stringify(values)).digest('hex'))
      throw new ConflictException('旧创建请求内容已变化，请保留原请求核对');
    if (!state.recordId) {
      if (!state.writeAttempted) throw new BadRequestException('旧请求尚未写入，请刷新后使用新版表单');
      throw new BadGatewayException('旧请求的正式创建结果仍待核实，请保留请求并联系管理员核对');
    }
    const row = await this.base.get('subsystems', state.recordId);
    if (!row || row.record_id !== state.recordId || row.fields['演示数据'] === true || ids(row.fields['所属项目']).length !== 1 ||
      ids(row.fields['所属项目'])[0] !== body.projectRecordId)
      throw new ConflictException('旧请求创建的正式档案与当前项目不一致，请核实');
    return { id: `base:${row.record_id}`, recordId: row.record_id!, name: text(row.fields['子系统名称']) || text(row.fields['业务系统名称']),
      number: text(row.fields['子系统编号']) || undefined, legacy: true,
      softwareType: text(row.fields['软件类型']), parkcode: text(row.fields['业务系统parkcode']) || null };
  }
}
