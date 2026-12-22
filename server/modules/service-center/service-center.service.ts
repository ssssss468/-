import { ReadCache } from './read-cache';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import type {
  AppMetadata,
  BusinessRecord,
  EntityDefinition,
  EntityKey,
  FieldDefinition,
  FieldValue,
  HandoverRequest,
  HandoverResult,
  ListQuery,
  ListResult,
  ProjectAreaCounts,
  SaveRecordRequest,
} from '@shared/api.interface';
import { BaseRepository, type BaseFilter } from './base.repository';
import { ENTITIES, definition } from './service-center.config';
import { loadProjectDispatch } from './project-dispatch.plan';
import { StaffAccountsService } from './staff-accounts.service';
import { PgDirectoryService } from './pg-directory.service';
import { ContractResponsibilitiesService } from './contract-responsibilities.service';
import { ProjectSetupService } from './project-setup.service';
import { ProjectDirectoryIndexService } from './project-directory-index.service';
import { PROJECT_SERVICE_STATES } from '@shared/api.interface';
import {
  date,
  effectiveStatus,
  ids,
  linkIds,
  projectRow,
  text,
  validateValues,
  type BaseRow,
} from './base-value';

function recordId(id: string): void {
  if (!/^rec[a-zA-Z0-9]+$/.test(id))
    throw new BadRequestException('档案标识无效');
}
const today = (): string => date(Date.now());
@Injectable()
export class ServiceCenterService {
  constructor(
    private readonly base: BaseRepository,
    private readonly pgDirectory: PgDirectoryService,
    private readonly staffAccounts: StaffAccountsService,
    private readonly projectSetup: ProjectSetupService,
    private readonly responsibilityIndex: ContractResponsibilitiesService,
    projectDirectory?: ProjectDirectoryIndexService,
  ) {
    this.reads = base.reads ?? new ReadCache();
    this.projectDirectory = projectDirectory ?? new ProjectDirectoryIndexService(base, pgDirectory);
  }
  private readonly reads: ReadCache;
  private readonly projectDirectory: ProjectDirectoryIndexService;
  projectAreaCounts(demo = false): Promise<ProjectAreaCounts> {
    return this.projectDirectory.areaCounts(demo);
  }
  metadata(): AppMetadata {
    return {
      entities: ENTITIES,
      connected: this.base.configured(),
      writesEnabled: this.base.writesEnabled(),
      demoWritesOnly: this.base.demoWritesOnly(),
      responsibilityBatchCreatesEnabled: this.base.responsibilityBatchCreatesEnabled(),
    };
  }
  private async normalizeStaffLinks(
    def: EntityDefinition,
    submitted: Record<string, FieldValue>,
  ): Promise<void> {
    const fields: FieldDefinition[] = def.fields.filter(
      (f: FieldDefinition) => f.type === 'link' && f.target === 'staff' && f.key in submitted,
    );
    for (const f of fields) {
      const label: string = f.label ?? f.key;
      const raw: FieldValue = submitted[f.key];
      const rawIds: string[] = linkIds(raw);
      if ((Array.isArray(raw) && rawIds.length !== raw.length) || (!f.multiple && rawIds.length > 1))
        throw new BadRequestException(label + '请选择一条有效档案');
      if (!rawIds.length) {
        submitted[f.key] = [];
        continue;
      }
      const resolved = await this.pgDirectory.resolveStaffLinks(rawIds);
      const baseIds: string[] = rawIds.map((rawId: string) => {
        const staff = resolved.get(rawId);
        if (!staff) throw new BadRequestException(label + '请选择一条有效档案');
        if (!staff.baseLinkId)
          throw new BadRequestException(label + '所选人员尚未建立项目档案关联，请联系管理员');
        return staff.baseLinkId;
      });
      submitted[f.key] = baseIds;
    }
  }
  private isRelation(key: EntityKey): boolean {
    return key === 'partyRelations' || key === 'contactRelations';
  }
  private names(key: EntityKey): string[] {
    const def: EntityDefinition = definition(key);
    return [
      ...new Set([
        def.nameField,
        ...def.fields.map((f: FieldDefinition) => f.key),
        '演示数据',
        ...(key === 'projects' ? ['运营／使用方关系', '项目合同关联', '历史服务责任'] : []),
        ...(key === 'contactRelations' ? ['联系电话'] : []),
      ]),
    ];
  }
  async list(key: EntityKey, query: ListQuery): Promise<ListResult> {
    if (key === 'staff') return this.pgDirectory.listStaff(query);
    if (key === 'grids') return this.pgDirectory.listGrids(query);
    if (!['projects', 'contacts', 'contactRelations', 'parties', 'partyRelations'].includes(key))
      return this.loadList(key, query);
    return this.reads.read([key === 'projects' ? 'project-lifecycle-v3-contract-search' : 'archive-v1', today(), key, query], 60, () => this.loadList(key, query));
  }
  private async loadList(key: EntityKey, query: ListQuery): Promise<ListResult> {
    if (query.providerId && key !== 'staff' && key !== 'projects')
      throw new BadRequestException('服务商筛选仅用于服务人员或项目档案');
    if (query.providerId) recordId(query.providerId);
    if (query.partyId && !this.isRelation(key))
      throw new BadRequestException('运营方筛选仅用于项目关联资料');
    if (query.contactId && key !== 'contactRelations')
      throw new BadRequestException('联系人筛选仅用于项目联系资料');
    if (query.gridIds !== undefined && key !== 'projects')
      throw new BadRequestException('行政区域筛选仅用于项目档案');
    if (key === 'projects' && query.gridIds !== undefined && !query.gridIds.trim())
      return { items: [], total: 0, hasMore: false };
    if (this.isRelation(key) && !query.projectId && !query.partyId && !query.contactId)
      throw new BadRequestException('请先选择项目或档案');
    if (query.projectId) recordId(query.projectId);
    if (query.partyId) recordId(query.partyId);
    if (query.contactId) recordId(query.contactId);
    const conditions: NonNullable<NonNullable<BaseFilter>['conditions']> = [];
    // Relationship demo status follows its project; the client cannot insert this field.
    if (!this.isRelation(key))
      conditions.push({
        field_name: '演示数据',
        operator: 'is',
        value: [query.demo ? 'true' : 'false'],
      });
    if (query.projectId)
      conditions.push({
        field_name: '所属项目',
        operator: 'contains',
        value: [query.projectId],
      });
    if (query.partyId)
      conditions.push({
        field_name: key === 'partyRelations' ? '运营／使用方' : '对接运营／使用方',
        operator: 'contains',
        value: [query.partyId],
      });
    if (query.contactId)
      conditions.push({ field_name: '联系人', operator: 'contains', value: [query.contactId] });
    if (query.status && key !== 'projects')
      conditions.push({
        field_name:
          key === 'providers'
              ? '准入状态'
              : '状态',
        operator: 'is',
        value: [query.status],
      });
    if (key === 'projects' && query.city)
      conditions.push({
        field_name: '市',
        operator: 'contains',
        value: [query.city],
      });
    if (key === 'projects' && query.responsibility)
      conditions.push({ field_name: '接单责任归属', operator: 'is', value: [query.responsibility] });
    if (key === 'projects' && query.grid)
      conditions.push({
        field_name: '所属服务网格',
        operator: 'contains',
        value: [query.grid],
      });
    const filter: BaseFilter = { conjunction: 'and', conditions };
    if (query.providerId) {
      if (key === 'staff') conditions.push({
        field_name: '所属服务商', operator: 'contains', value: [query.providerId],
      });
      else (filter.children ??= []).push({
        conjunction: 'or',
        conditions: ['售后负责经销商', '关联服务商'].map(field_name => ({
          field_name, operator: 'contains', value: [query.providerId],
        })),
      });
    }
    if (query.gridIds !== undefined) {
      const gridIds = [...new Set(query.gridIds.split(','))];
      gridIds.forEach(recordId);
      const gridConditions: typeof conditions = [];
      for (let offset = 0; offset < gridIds.length; offset += 10) {
        gridConditions.push({
          field_name: '所属服务网格',
          operator: 'contains',
          value: gridIds.slice(offset, offset + 10),
        });
      }
      (filter.children ??= []).push({ conjunction: 'or', conditions: gridConditions });
    }
    if (key === 'projects' && query.owner)
      conditions.push({
        field_name: '默认接单负责人',
        operator: 'contains',
        value: [query.owner],
      });
    if (query.search?.trim()) {
      const searchFields: string[] =
        key === 'projects'
          ? ['项目名称', '详细地址']
          : key === 'contacts'
            ? ['姓名', '电话']
            : [definition(key).nameField];
      const searchConditions: typeof conditions = searchFields.map((name: string) => ({
        field_name: name, operator: 'contains', value: [query.search.trim()],
      }));
      if (key === 'projects') {
        const relations = await this.projectDirectory.contractRelations(query.search, query.demo);
        if (relations.length > 400) throw new BadRequestException('合同号关联记录过多，请核对完整合同号');
        for (let offset = 0; offset < relations.length; offset += 10)
          searchConditions.push({ field_name: '项目合同关联', operator: 'contains', value: relations.slice(offset, offset + 10) });
      }
      (filter.children ??= []).push({
          conjunction: 'or',
          conditions: searchConditions,
      });
    }
    if (key === 'projects' && query.status) {
      if (!(PROJECT_SERVICE_STATES as readonly string[]).includes(query.status))
        throw new BadRequestException('项目状态筛选无效');
      if (!await this.responsibilityIndex.mayHaveProjectState(query.status, query.demo))
        return { items: [], hasMore: false, total: 0 };
      // Continue the native cursor on the server. Never filter only the visible client page.
      const visible: BusinessRecord[] = [];
      const seen = new Set<string>();
      const size = query.pageSize ?? 20;
      let cursor = query.cursor;
      do {
        const page = await this.base.search(key, this.names(key), filter, cursor, size - visible.length);
        const decorated = await this.decorate(key, page.items ?? []);
        if (decorated.some((row) => !row.values['项目状态']))
          throw new ServiceUnavailableException('服务责任状态正在更新，请稍后重试');
        visible.push(...decorated.filter((row) => row.values['项目状态'] === query.status));
        if (!page.has_more) return { items: visible, hasMore: false };
        if (!page.page_token || seen.has(page.page_token)) throw new ConflictException('项目分页异常，请重试');
        seen.add(page.page_token);
        cursor = page.page_token;
      } while (visible.length < size);
      return { items: visible, hasMore: true, nextCursor: cursor };
    }
    let source = await this.base.search(
      key,
      this.names(key),
      filter,
      query.cursor,
      this.isRelation(key) && query.projectId ? 100 : (query.pageSize ?? 20),
    );
    if ((this.isRelation(key) && query.projectId) || (key === 'grids' && query.all)) {
      let cursor: string | undefined = source.page_token;
      const rows: BaseRow[] = [...(source.items ?? [])];
      while (source.has_more) {
        if (!cursor || rows.length >= (key === 'grids' ? 2000 : 1000))
          throw new ConflictException('本项目关系数量较多，请在底表核对后查看');
        source = await this.base.search(
          key,
          this.names(key),
          filter,
          cursor,
          key === 'grids' ? 500 : 100,
        );
        rows.push(...(source.items ?? []));
        cursor = source.page_token;
      }
      const items: BusinessRecord[] = await this.decorate(key, rows);
      const visible: BusinessRecord[] = query.all
        ? items
        : items.filter(
            (row: BusinessRecord) => row.effectiveStatus === '当前有效',
          );
      return { items: visible, hasMore: false, total: visible.length };
    }
    return {
      items: await this.decorate(key, source.items ?? []),
      total: source.total,
      hasMore: Boolean(source.has_more),
      nextCursor: source.has_more ? source.page_token : undefined,
    };
  }
  async get(key: EntityKey, id: string): Promise<BusinessRecord> {
    if (key === 'staff') return this.pgDirectory.getStaff(id);
    if (key === 'grids') return this.pgDirectory.getGrid(id);
    recordId(id);
    if (['projects', 'contacts', 'parties'].includes(key))
      return this.reads.read([key === 'projects' ? 'project-record-lifecycle-v2' : 'record-v1', today(), key, id], 60, () => this.loadRecord(key, id));
    return this.loadRecord(key, id);
  }
  private async loadRecord(key: EntityKey, id: string): Promise<BusinessRecord> {
    const row: BaseRow | undefined = await this.base.get(key, id);
    if (!row) throw new NotFoundException('档案不存在或无权访问');
    return (await this.decorate(key, [row]))[0];
  }
  private async decorate(
    key: EntityKey,
    rows: BaseRow[],
  ): Promise<BusinessRecord[]> {
    const def: EntityDefinition = definition(key);
    const records: BusinessRecord[] = rows.map((row: BaseRow) =>
      projectRow(row, def),
    );
    const targets: Map<EntityKey, Set<string>> = new Map();
    const extraProviderIds: string[] = [];
    for (const f of def.fields.filter(
      (item: FieldDefinition) => item.type === 'link',
    )) {
      if (key === 'projects' && (f.target === 'staff' || f.target === 'grids')) continue;
      if (key === 'projects' && f.target === 'providers') {
        rows.forEach((r: BaseRow) =>
          ids(r.fields[f.key]).forEach((id: string) =>
            extraProviderIds.push(id),
          ),
        );
        continue;
      }
      const set: Set<string> = targets.get(f.target) ?? new Set();
      rows.forEach((r: BaseRow) =>
        ids(r.fields[f.key]).forEach((id: string) => set.add(id)),
      );
      targets.set(f.target, set);
    }
    const resolved: Map<EntityKey, Map<string, BaseRow>> = new Map();
    const [dispatch, , states] = await Promise.all([
      key === 'projects' && rows.length
        ? loadProjectDispatch(this.base, rows, extraProviderIds)
        : undefined,
      key === 'projects' && rows.length ? this.projectParties(rows, records) : undefined,
      key === 'projects' && rows.length ? this.responsibilityIndex.projectStates(rows) : undefined,
      ...[...targets].map(
        async ([target, targetIds]: [EntityKey, Set<string>]) => {
          const linked: BaseRow[] = await this.base.batchGet(target, [
            ...targetIds,
          ]);
          resolved.set(
            target,
            new Map(linked.map((r: BaseRow) => [r.record_id, r])),
          );
        },
      ),
    ]);
    if (dispatch) {
      resolved.set('staff', dispatch.staff);
      resolved.set('grids', dispatch.grids);
      resolved.set('providers', dispatch.providers);
    }
    records.forEach((r: BusinessRecord, index: number) => {
      if (states) {
        r.values['项目状态'] = states.get(r.id) ?? '';
        r.values['项目状态说明'] = states.get(r.id) ? '' : '服务责任索引正在更新，请稍后刷新';
      }
      if (key === 'grids') {
        const stamp: unknown = rows[index].fields['最近同步时间'];
        const ms: number = Number(stamp);
        r.values['最近同步时间'] =
          ms > 0 && Number.isFinite(ms)
            ? new Intl.DateTimeFormat('zh-CN', {
                timeZone: 'Asia/Shanghai',
                year: 'numeric',
                month: '2-digit',
                day: '2-digit',
                hour: '2-digit',
                minute: '2-digit',
                hour12: false,
              }).format(new Date(ms))
            : '';
      }
      for (const f of def.fields.filter(
        (item: FieldDefinition) => item.type === 'link',
      )) {
        const result = dispatch?.results.get(r.id);
        const linkedIds = result && f.key === '默认接单负责人' ? result.defaultPersonIds : ids(rows[index].fields[f.key]);
        r.labels[f.key] = linkedIds.map(
          (id: string) =>
            text(
              resolved.get(f.target)?.get(id)?.fields[
                definition(f.target).nameField
              ],
            ) || '档案待核实',
        );
      }
      const projectDispatch = dispatch?.results.get(r.id);
      if (projectDispatch) {
        r.values['默认接单负责人'] = projectDispatch.defaultPersonIds;
        r.values['接单负责人来源'] = projectDispatch.source;
        r.values['接单配置说明'] = projectDispatch.reason ?? '';
        r.values['实际接单负责人'] = projectDispatch.personIds;
        r.labels['实际接单负责人'] = projectDispatch.personIds.map(id => text(dispatch?.staff.get(id)?.fields['姓名']));
      }
      if (this.isRelation(key)) {
        const target: EntityKey =
          key === 'partyRelations' ? 'parties' : 'contacts';
        const name: string =
          key === 'partyRelations' ? '运营／使用方' : '联系人';
        const linked: BaseRow | undefined = resolved
          .get(target)
          ?.get(ids(rows[index].fields[name])[0]);
        r.effectiveStatus = effectiveStatus(
          rows[index].fields,
          text(linked?.fields['状态']) === '有效',
          today(),
        );
        if (key === 'contactRelations') {
          r.values['联系电话'] = linked ? text(linked.fields['电话']) : text(rows[index].fields['联系电话']);
          const sourceNote: string = text(rows[index].fields['变更说明']);
          r.values['原系统职位'] = sourceNote.startsWith('历史车场联系人线索；')
            ? sourceNote.match(/来源职位：([^；。]*)/)?.[1]?.trim() || ''
            : '';
        }
      }
    });
    return records;
  }
  private async projectParties(
    rows: BaseRow[],
    records: BusinessRecord[],
  ): Promise<void> {
    const relationships: BaseRow[] = await this.base.batchGet(
      'partyRelations',
      rows.flatMap((r: BaseRow) => ids(r.fields['运营／使用方关系'])),
    );
    const units: BaseRow[] = await this.base.batchGet(
      'parties',
      relationships.flatMap((r: BaseRow) => ids(r.fields['运营／使用方'])),
    );
    const unitsById: Map<string, BaseRow> = new Map(
      units.map((r: BaseRow) => [r.record_id, r]),
    );
    records.forEach((r: BusinessRecord) => {
      r.labels['当前运营／使用方'] = relationships
        .filter(
          (rel: BaseRow) =>
            ids(rel.fields['所属项目']).includes(r.id) &&
            effectiveStatus(
              rel.fields,
              text(
                unitsById.get(ids(rel.fields['运营／使用方'])[0])?.fields[
                  '状态'
                ],
              ) === '有效',
              today(),
            ) === '当前有效',
        )
        .map((rel: BaseRow) =>
          text(
            unitsById.get(ids(rel.fields['运营／使用方'])[0])?.fields[
              '主体名称'
            ],
          ),
        );
    });
  }
  async save(
    key: EntityKey,
    body: SaveRecordRequest,
    id?: string,
    demo = false,
  ): Promise<BusinessRecord> {
    if (
      !body ||
      !body.values ||
      Array.isArray(body.values) ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        body.requestId ?? '',
      )
    )
      throw new BadRequestException('保存请求格式错误，请重新打开编辑窗口');
    if (key === 'staff') {
      const bindStaff = !id && !demo;
      if (!bindStaff && body.feishuUserId !== undefined)
        throw new BadRequestException('只能在新增正式服务人员时绑定飞书账号。');
      const account = bindStaff ? await this.staffAccounts.resolve(body.feishuUserId) : undefined;
      return this.pgDirectory.saveStaff(body, id, account);
    }
    if (key === 'grids') return this.pgDirectory.saveGrid(body, id);
    const def: EntityDefinition = definition(key);
    if (def.readOnly) throw new ForbiddenException('服务网格由CRM统一维护');
    let previous: BaseRow | undefined;
    if (id) {
      recordId(id);
      previous = await this.base.get(key, id);
      if (!previous) throw new NotFoundException('档案不存在');
    }
    const contact = body.projectContact;
    const creatingContact = Boolean(contact && !id);
    if (contact && (key !== 'contactRelations' || (creatingContact && '联系人' in body.values)))
      throw new BadRequestException('项目联系人资料与当前操作不匹配。');
    const contactName = contact?.name?.trim() ?? '';
    const phone = contact?.phone?.replace(/[\s()-]/g, '') ?? '';
    if (contact && (!/^1[3-9]\d{9}$/.test(phone) || (creatingContact && !contactName)))
      throw new BadRequestException(creatingContact ? '请填写姓名和有效的 11 位手机号。' : '请输入有效的 11 位手机号。');
    if (body.feishuUserId !== undefined)
      throw new BadRequestException('只能在新增正式服务人员时绑定飞书账号。');
    let values: Record<string, FieldValue>;
    try {
      const submitted = { ...body.values };
      if (key === 'projects' && previous) {
        // Older project editors submit a full snapshot including fields now managed by the server.
        for (const field of ['项目状态', '省', '市', '区／县', '所属服务网格', '关联服务商', '服务范围说明'])
          delete submitted[field];
        // A legacy project without an address can still have its service team edited.
        if (typeof submitted['详细地址'] === 'string' &&
          submitted['详细地址'].trim() === text(previous.fields['详细地址']).trim())
          delete submitted['详细地址'];
      }
      await this.normalizeStaffLinks(def, submitted);
      const fields = creatingContact ? def.fields.filter((field) => field.key !== '联系人') : def.fields;
      values = validateValues(creatingContact ? { ...def, fields } : def, submitted, !id);
    } catch (error: unknown) {
      throw new BadRequestException(
        error instanceof Error ? error.message : '资料格式错误',
      );
    }
    if (key === 'projects') await this.projectSetup.prepare(values, previous, previous?.fields['演示数据'] === true || demo);
    const merged: Record<string, unknown> = { ...previous?.fields, ...values };
    if (key === 'providers' && '默认接单负责人' in values) {
      const selected: string[] = ids(values['默认接单负责人']);
      if (selected.length) {
        if (!id || selected.length !== 1)
          throw new BadRequestException('请先保存服务商，再指定一名默认接单负责人');
        const resolved = await this.pgDirectory.resolveStaffLinks([selected[0]]);
        const person = resolved.get(selected[0]);
        const providerPgId: string | undefined = await this.pgDirectory.providerIdByLink(id);
        if (!person || !person.active || !providerPgId || person.providerId !== providerPgId)
          throw new BadRequestException('默认接单负责人必须是在岗且属于本服务商的人员');
      }
    }
    if (key === 'projects' && text(merged['接单责任归属']) === '服务商负责' &&
      ('项目指定接单负责人' in values || '售后负责经销商' in values || '接单责任归属' in values)) {
      const selected: string[] = ids(merged['项目指定接单负责人']);
      const dealerIds: string[] = ids(merged['售后负责经销商']);
      if (selected.length) {
        const resolved = selected.length === 1
          ? await this.pgDirectory.resolveStaffLinks(selected) : undefined;
        const person = resolved?.get(selected[0]);
        const dealerPgId: string | undefined = dealerIds.length === 1
          ? await this.pgDirectory.providerIdByLink(dealerIds[0]) : undefined;
        if (!person || !person.active || !dealerPgId || person.providerId !== dealerPgId)
          throw new BadRequestException('经销商项目的指定接单人必须是在岗且属于负责经销商的人员');
      }
    }
    if (this.isRelation(key)) {
      const projectIds: string[] = ids(merged['所属项目']);
      if (projectIds.length !== 1)
        throw new BadRequestException('每条关系必须属于一个项目');
      const start: string = date(merged['生效日期']);
      const end: string = date(merged['结束日期']);
      if (start && end && end < start)
        throw new BadRequestException('结束日期不能早于生效日期');
      if (
        id &&
        ids(previous?.fields['所属项目']).length > 0 &&
        ids(previous.fields['所属项目'])[0] !== projectIds[0]
      )
        throw new BadRequestException(
          '不能把既有关系转移到其他项目，请新增关系',
        );
    }
    for (const f of def.fields.filter(
      (item: FieldDefinition) => item.type === 'link' && item.key in values,
    )) {
      const linkedIds: string[] = ids(values[f.key]);
      if (f.target === 'staff') {
        const resolved = await this.pgDirectory.resolveStaffLinks(linkedIds);
        if (resolved.size !== linkedIds.length)
          throw new BadRequestException(f.label + '包含不存在的档案');
        continue;
      }
      const linkedRows: BaseRow[] = await this.base.batchGet(
        f.target,
        linkedIds,
      );
      if (linkedRows.length !== linkedIds.length)
        throw new BadRequestException(f.label + '包含不存在的档案');
    }
    const payload: Record<string, FieldValue | null> = { ...values };
    def.fields
      .filter((f: FieldDefinition) => f.type === 'date' && f.key in values)
      .forEach((f: FieldDefinition) => {
        payload[f.key] = values[f.key]
          ? Date.parse(String(values[f.key]) + 'T00:00:00+08:00')
          : null;
      });
    if (!id) payload['演示数据'] = demo;
    if (key === 'projects') {
      const project = { record_id: id ?? '', fields: { ...merged, ...payload } };
      const result = (await loadProjectDispatch(this.base, [project])).results.get(project.record_id);
      if (result) {
        payload['默认接单负责人'] = result.defaultPersonIds;
        payload['接单负责人来源'] = result.source;
      }
    }
    if (this.isRelation(key)) {
      const target: EntityKey =
        key === 'partyRelations' ? 'parties' : 'contacts';
      const targetField: string =
        target === 'parties' ? '运营／使用方' : '联系人';
      const project: BaseRow | undefined = await this.base.get(
        'projects',
        ids(merged['所属项目'])[0],
      );
      const targetId = ids(merged[targetField])[0];
      let targetName: string;
      if (contact) {
        if (!project) throw new BadRequestException('项目档案不存在。');
        if (id && (!targetId || targetId !== ids(previous?.fields['联系人'])[0]))
          throw new BadRequestException('请先保存更换的联系人，再修改其手机号。');
        const duplicates = await this.base.search('contacts', ['姓名', '电话', '状态'], {
          conjunction: 'and',
          conditions: [{ field_name: '电话', operator: 'is', value: [phone] }],
        }, undefined, 50);
        const matching = duplicates.items ?? [];
        if (duplicates.has_more || matching.some((entry) => entry.record_id !== targetId &&
          (!creatingContact || text(entry.fields['姓名']) !== contactName || text(entry.fields['状态']) !== '有效')) ||
          (creatingContact && matching.length > 1))
          throw new ConflictException('该手机号已用于其他联系人，请核对后选择已有档案。');
        const targetRow = targetId ? await this.base.get('contacts', targetId) : matching[0];
        if (id && !targetRow) throw new NotFoundException('联系人档案不存在。');
        if (targetRow) {
          if (!id) {
            const relations = await this.base.search('contactRelations', ['联系人'], {
              conjunction: 'and',
              conditions: [
                { field_name: '所属项目', operator: 'contains', value: [project.record_id] },
                { field_name: '联系人', operator: 'contains', value: [targetRow.record_id] },
              ],
            }, undefined, 1);
            if (relations.items?.length)
              throw new ConflictException('该联系人已关联当前项目，请调整已有的项目联系人。');
          } else if (text(targetRow.fields['电话']) !== phone) {
            await this.base.write('contacts', { 电话: phone }, targetRow.record_id);
          }
          payload['联系人'] = [targetRow.record_id];
          targetName = text(targetRow.fields['姓名']);
        } else {
          const created = await this.base.write('contacts', {
            姓名: contactName, 电话: phone, 状态: '有效', 演示数据: project.fields['演示数据'] === true,
          }, undefined, body.requestId);
          payload['联系人'] = [created.record_id];
          targetName = contactName;
        }
      } else {
        const targetRow = targetId ? await this.base.get(target, targetId) : undefined;
        targetName = text(targetRow?.fields[definition(target).nameField]);
      }
      payload['关系名称'] =
        targetName +
        ' · ' +
        text(project?.fields['项目名称']);
      if (!id) payload['演示数据'] = project?.fields['演示数据'] === true;
    }
    const saved: BaseRow = await this.base.write(
      key,
      payload,
      id,
      body.requestId,
    );
    return this.get(key, saved.record_id);
  }
  async handover(
    projectId: string,
    body: HandoverRequest,
  ): Promise<HandoverResult> {
    recordId(projectId);
    recordId(body.oldRelationId);
    recordId(body.newPartyId);
    const old: BusinessRecord = await this.loadRecord(
      'partyRelations',
      body.oldRelationId,
    );
    if (!ids(old.values['所属项目']).includes(projectId))
      throw new ForbiddenException('关系不属于当前项目');
    if (old.effectiveStatus !== '当前有效')
      throw new BadRequestException('仅当前有效的运营关系可以办理交接');
    if (ids(old.values['运营／使用方']).includes(body.newPartyId))
      throw new BadRequestException('请选择不同的新运营／使用方');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(body.effectiveDate))
      throw new BadRequestException('请填写有效交接日期');
    const effectiveTime = Date.parse(body.effectiveDate + 'T00:00:00+08:00');
    if (
      !Number.isFinite(effectiveTime) ||
      date(effectiveTime) !== body.effectiveDate
    )
      throw new BadRequestException('请填写有效交接日期');
    const end: string = date(
      Date.parse(body.effectiveDate + 'T00:00:00+08:00') - 86400000,
    );
    if (date(old.values['生效日期']) && end < date(old.values['生效日期']))
      throw new BadRequestException('交接日期不能早于原关系生效日期');
    const contactIds: string[] = body.contactRelationIds ?? [];
    const contacts: BusinessRecord[] = await Promise.all(
      contactIds.map((id: string) => this.loadRecord('contactRelations', id)),
    );
    if (
      contacts.some(
        (r: BusinessRecord) =>
          !ids(r.values['所属项目']).includes(projectId) ||
          !ids(r.values['对接运营／使用方']).some((id: string) =>
            ids(old.values['运营／使用方']).includes(id),
          ),
      )
    )
      throw new BadRequestException('交接联系人必须属于本项目及原运营／使用方');
    if (
      contacts.some(
        (r: BusinessRecord) =>
          date(r.values['生效日期']) && date(r.values['生效日期']) > end,
      )
    )
      throw new BadRequestException(
        '交接日期早于所选联系人关系的生效日期，请调整日期或联系人',
      );
    const done: string[] = [];
    let next: BusinessRecord;
    try {
      next = await this.save('partyRelations', {
        requestId: body.requestId,
        values: {
          所属项目: [projectId],
          '运营／使用方': [body.newPartyId],
          负责范围: body.scope,
          关系确认状态: '有效',
          生效日期: body.effectiveDate,
          变更说明: body.note,
        },
      });
      done.push('新运营关系已建立');
      for (const contact of contacts) {
        await this.save(
          'contactRelations',
          {
            requestId: body.requestId,
            values: { 结束日期: end, 变更说明: body.note },
          },
          contact.id,
        );
        done.push('联系人关系已结束：' + contact.name);
      }
      await this.save(
        'partyRelations',
        {
          requestId: body.requestId,
          values: { 结束日期: end, 变更说明: body.note },
        },
        old.id,
      );
      done.push('原运营关系已结束');
    } catch (error: unknown) {
      if (!done.length) throw error;
      throw new ConflictException(
        '交接未全部完成：' +
          done.join('；') +
          '。请查看全部关系核对后继续，勿重复新建。',
      );
    }
    return { newRelationId: next.id, completedSteps: done };
  }
}
