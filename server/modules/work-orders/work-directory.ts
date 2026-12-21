import { ForbiddenException, Inject, Injectable, NotFoundException, Optional, UnauthorizedException } from '@nestjs/common';
import { DRIZZLE_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { and, eq as dbEq } from 'drizzle-orm';
import { employeeStaffId } from '../employee-auth/employee-actor';
import { staff as deliveryStaff } from '../delivery/legacy/database/schema';
import { BaseRepository, type BaseFilter } from '../service-center/base.repository';
import { effectiveStatus, ids, text, type BaseRow } from '../service-center/base-value';
import { loadProjectDispatch, resolveDispatch } from '../service-center/project-dispatch.plan';
import type { WorkTransferProvider } from '../../../shared/work-orders';
import { demoMode, onlineWorkPilot, pilotProject, pilotStaff, type CustomerIdentity, type StaffIdentity, type WorkProject } from './work-order.model';

export const demoStaff: StaffIdentity[] = [
  { id: 'staff-chen', providerId: 'demo-provider', userId: 'staff-chen', openId: 'demo-chen', name: '陈工', phone: '400-000-0000' },
  { id: 'staff-li', providerId: 'demo-provider', userId: 'staff-li', openId: 'demo-li', name: '李工', phone: '400-000-0000' },
  { id: 'staff-coordinator', providerId: 'demo-provider', userId: 'staff-coordinator', openId: 'demo-coordinator', name: '外派协调员' },
  { id: 'staff-partner', providerId: 'demo-partner', userId: 'staff-partner', openId: 'demo-partner', name: '外派工程师' },
];
const demoCustomer: CustomerIdentity = { id: 'demo-customer', name: '陈晓', phone: '13800138000' };
const demoProject: WorkProject = {
  id: 'demo-project', name: '科创中心停车场', address: '演示园区 · 北区',
  site: { latitude: 23.132, longitude: 113.264, radius: 200 },
};
const demoGrid: BaseRow = {
  record_id: 'demo-grid', fields: { 网格名称: '演示园区服务网格', 状态: '有效', 网格负责人: [{ id: demoStaff[0].id }], 演示数据: true },
};
const demoProjectRow: BaseRow = {
  record_id: demoProject.id, fields: { 所属服务网格: [{ id: demoGrid.record_id }], 接单责任归属: '我方网格负责', 演示数据: true },
};

const eq = (field_name: string, value: string): BaseFilter => ({
  conjunction: 'and', conditions: [{ field_name, operator: 'is', value: [value] }],
});
const staffFields = ['姓名', '状态', '妙搭用户ID', '飞书OpenID', '对外服务电话', '所属服务商'];

function staffFrom(row?: BaseRow, employeeActor?: string): StaffIdentity | undefined {
  if (!row?.record_id || text(row.fields['状态']) !== '在岗') return undefined;
  const userId = employeeActor || text(row.fields['妙搭用户ID']);
  const openId = text(row.fields['飞书OpenID']);
  const name = text(row.fields['姓名']);
  if (!userId || !openId && !employeeActor || !name) return undefined;
  return { id: row.record_id, userId, openId, name, providerId: ids(row.fields['所属服务商'])[0], phone: text(row.fields['对外服务电话']) || undefined };
}

@Injectable()
export class WorkDirectory {
  constructor(private readonly base: BaseRepository, @Optional() @Inject(DRIZZLE_DATABASE) private readonly db?: PostgresJsDatabase) {}

  async staff(userId: string | undefined, demoChoice?: string) {
    if (demoMode()) return demoStaff.find((person) => person.id === demoChoice) ?? demoStaff[0];
    if (!userId) throw new UnauthorizedException('请先完成登录。');
    const employeeId = employeeStaffId(userId);
    if (employeeId) {
      const [person] = this.db ? await this.db.select().from(deliveryStaff).where(
        and(dbEq(deliveryStaff.id, employeeId), dbEq(deliveryStaff.status, 'active')),
      ).limit(1) : [];
      const sourceId = person?.staffNo.startsWith('BASE-') ? person.staffNo.slice(5) : '';
      const identity = sourceId ? staffFrom(await this.base.get('staff', sourceId), userId) : undefined;
      if (!identity) throw new ForbiddenException('当前手机号未绑定有效在岗人员');
      if (onlineWorkPilot() && !pilotStaff().includes(identity.id)) throw new ForbiddenException('当前账号未加入工单试点。');
      return identity;
    }
    const response = await this.base.search('staff', staffFields, eq('妙搭用户ID', userId), undefined, 2);
    const rows = response.items ?? [];
    const identity = rows.length === 1 && !response.has_more ? staffFrom(rows[0]) : undefined;
    if (!identity) throw new ForbiddenException('当前飞书账号未绑定唯一在岗服务人员。');
    if (onlineWorkPilot() && !pilotStaff().includes(identity.id))
      throw new ForbiddenException('当前账号未加入工单试点。');
    return identity;
  }

  async customer(phone: string, formal = false): Promise<CustomerIdentity | undefined> {
    if (demoMode()) return phone === demoCustomer.phone ? demoCustomer : undefined;
    const response = await this.base.search('contacts', ['姓名', '电话', '状态', '演示数据'], eq('电话', phone), undefined, 10);
    const rows = (response.items ?? []).filter((row) =>
      text(row.fields['状态']) === '有效' && text(row.fields['电话']).trim() === phone);
    const row = rows[0];
    return rows.length === 1 && !response.has_more && row.record_id && (!formal || row.fields['演示数据'] !== true) ?
      { id: row.record_id, name: text(row.fields['姓名']), phone, excludeDemoProjects: formal } : undefined;
  }

  private async allowedProjects(customer: CustomerIdentity, projectId?: string) {
    if (demoMode()) return new Set([demoProject.id]);
    const allowed = new Set<string>();
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', dateStyle: 'short' }).format(new Date());
    const fields = ['联系人', '所属项目', '允许提单', '关系确认状态', '生效日期', '结束日期'];
    const conditions: NonNullable<BaseFilter['conditions']> = [{ field_name: '联系人', operator: 'contains', value: [customer.id] }];
    if (projectId) conditions.push({ field_name: '所属项目', operator: 'contains', value: [projectId] });
    let cursor: string | undefined;
    do {
      const result = await this.base.search('contactRelations', fields, { conjunction: 'and', conditions }, cursor, 500);
      for (const row of result.items ?? []) {
        if (row.fields['允许提单'] === true && ids(row.fields['联系人']).includes(customer.id) &&
            effectiveStatus(row.fields, true, today) === '当前有效') {
          allowed.add(ids(row.fields['所属项目'])[0]);
        }
      }
      const next = result.has_more ? result.page_token : undefined;
      if (next === cursor) break;
      cursor = next;
    } while (cursor);
    return allowed;
  }

  /** Check a known report target without first listing every project. */
  async verifyReportTarget(customer: CustomerIdentity, projectId: string): Promise<boolean> {
    if (!/^rec[a-zA-Z0-9]+$/.test(projectId)) return false;
    const selected = customer.projectScope ?? pilotProject();
    if (selected && selected !== projectId) return false;
    const [allowed, row] = await Promise.all([
      this.allowedProjects(customer, projectId), this.base.get('projects', projectId),
    ]);
    if (!allowed.has(projectId) || row?.record_id !== projectId) return false;
    if (selected && row.fields['演示数据'] !== true) return false;
    if (!selected && customer.excludeDemoProjects && row.fields['演示数据'] === true) return false;
    this.projectRows.set(customer, [row]);
    this.verified.set(customer, Promise.resolve([
      { id: projectId, name: text(row.fields['项目名称']), address: text(row.fields['详细地址']) },
    ]));
    return true;
  }

  async canReport(customer: CustomerIdentity, projectId: string) {
    const selected = customer.projectScope ?? pilotProject();
    if (this.verified.has(customer)) return (await this.projects(customer)).some(row => row.id === projectId);
    if (selected && selected !== projectId || !(await this.allowedProjects(customer)).has(projectId)) return false;
    if (!customer.excludeDemoProjects) return true;
    const project = await this.base.get('projects', projectId);
    return Boolean(project && project.fields['演示数据'] !== true);
  }

  // Identity objects are issued per request, never shared between sessions.
  private readonly projectRows = new WeakMap<CustomerIdentity, BaseRow[]>();
  private readonly verified = new WeakMap<CustomerIdentity, Promise<Pick<WorkProject, 'id' | 'name' | 'address'>[]>>();
  async projects(customer: CustomerIdentity) {
    const result = this.verified.get(customer) ?? this.resolveProjects(customer);
    this.verified.set(customer, result);
    return result;
  }

  private async resolveProjects(customer: CustomerIdentity) {
    if (demoMode()) return [demoProject].map(({ id, name, address }) => ({ id, name, address }));
    const allowed = await this.allowedProjects(customer);
    const selected = customer.projectScope ?? pilotProject();
    if (selected) return allowed.has(selected) ? (await this.base.batchGet('projects', [selected])).flatMap((row) =>
      row.record_id && row.fields['演示数据'] === true ?
        [{ id: row.record_id, name: text(row.fields['项目名称']), address: text(row.fields['详细地址']) }] : []) : [];
    const rows = await this.base.batchGet('projects', [...allowed]);
    this.projectRows.set(customer, rows);
    return rows.flatMap((row) => row.record_id &&
      (!customer.excludeDemoProjects || row.fields['演示数据'] !== true) ?
      [{ id: row.record_id, name: text(row.fields['项目名称']), address: text(row.fields['详细地址']) }] : []);
  }

  async archiveFilters(projectIds?: string[]) {
    if (demoMode()) return {
      projects: [{ id: demoProject.id, name: demoProject.name }],
      staff: demoStaff.map(({ id, name }) => ({ id, name })),
    };
    const pilot = pilotProject();
    const load = async (table: 'staff' | 'projects', nameField: string) => {
      const entries: { id: string; name: string }[] = [];
      let cursor: string | undefined;
      do {
        const response = await this.base.search(table, [nameField], { conjunction: 'and', conditions: [] }, cursor, 500);
        for (const row of response.items ?? []) {
          if (row.record_id) entries.push({ id: row.record_id, name: text(row.fields[nameField]) });
        }
        const next = response.has_more ? response.page_token : undefined;
        if (next === cursor) break;
        cursor = next;
      } while (cursor);
      return entries.filter((entry) => entry.name).sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
    };
    if (pilot) {
      const [project, staff] = await Promise.all([this.project(pilot, false), this.transferCandidates()]);
      return { projects: [{ id: project.id, name: project.name }], staff: staff.map(({ id, name }) => ({ id, name })) };
    }
    const [projects, staff] = await Promise.all([
      projectIds ? this.base.batchGet('projects', projectIds).then(rows => rows.flatMap(row =>
        row.record_id ? [{ id: row.record_id, name: text(row.fields['项目名称']) }] : [])
        .sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'))) : load('projects', '项目名称'),
      load('staff', '姓名'),
    ]);
    return { projects, staff };
  }

  async transferCandidates(): Promise<StaffIdentity[]> {
    if (demoMode()) return demoStaff;
    if (onlineWorkPilot()) {
      const people = await Promise.all(pilotStaff().map((id) => this.transferTarget(id)));
      return people.filter((person) => person !== undefined);
    }
    return this.base.reads ? this.base.reads.read(['transfer-v1'], 30, () => this.loadCandidates()) : this.loadCandidates();
  }

  private async loadCandidates() {
    const people = new Map<string, StaffIdentity>();
    let cursor: string | undefined;
    do {
      const result = await this.base.search('staff', [...staffFields, '演示数据'],
        eq('状态', '在岗'), cursor, 500);
      for (const row of result.items ?? []) {
        const person = staffFrom(row);
        if (person && row.fields['演示数据'] !== true) people.set(person.id, person);
      }
      const next = result.has_more ? result.page_token : undefined;
      if (next === cursor) break;
      cursor = next;
    } while (cursor);
    return [...people.values()].sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
  }

  async transferProviders(candidates: StaffIdentity[]): Promise<WorkTransferProvider[]> {
    const providerIds = [...new Set(candidates.flatMap((person) => person.providerId ? [person.providerId] : []))];
    if (!providerIds.length) return [];
    const providers = demoMode() ? [
      { record_id: 'demo-provider', fields: { 服务商名称: '艾科智泊' } },
      { record_id: 'demo-partner', fields: { 服务商名称: '合作服务商' } },
    ].filter((row) => providerIds.includes(row.record_id)) :
      candidates.length > 1 && this.base.reads
        ? await this.base.reads.read(['provider-v1', providerIds], 30, () => this.base.batchGet('providers', providerIds))
        : await this.base.batchGet('providers', providerIds);
    return providers.flatMap((row) => {
      const id = row.record_id;
      const name = text(row.fields['服务商名称']);
      return id && name ? [{ id, name, staff: candidates.filter((person) => person.providerId === id)
        .map(({ id, name, phone }) => ({ id, name, phone })) }] : [];
    }).sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
  }

  async transferTarget(id: string) {
    if (demoMode()) return demoStaff.find((person) => person.id === id);
    if (!/^rec[A-Za-z0-9]+$/.test(id) || (onlineWorkPilot() && !pilotStaff().includes(id))) return undefined;
    const row = await this.base.get('staff', id);
    return row?.fields['演示数据'] === true && !onlineWorkPilot() ? undefined : staffFrom(row);
  }

  async externalCoordinator() {
    if (demoMode()) return demoStaff[2];
    const id = process.env.AISERVICE_EXTERNAL_COORDINATOR_STAFF_ID?.trim();
    return id ? this.transferTarget(id) : undefined;
  }

  async project(id: string, includeOwner = true, customer?: CustomerIdentity): Promise<WorkProject> {
    if (demoMode()) {
      if (id !== demoProject.id) throw new NotFoundException('项目不存在。');
      const staffRows = new Map(demoStaff.map(({ id }) => [id, { record_id: id, fields: { 状态: '在岗', 演示数据: true } }]));
      const dispatch = resolveDispatch(demoProjectRow, new Map([[demoGrid.record_id, demoGrid]]), staffRows);
      return { ...demoProject, owner: includeOwner ? demoStaff.find(person => person.id === dispatch.personIds[0]) : undefined,
        ownerSource: dispatch.source };
    }
    const verified = customer && this.projectRows.get(customer)?.find(item => item.record_id === id);
    const row = verified ?? await this.base.get('projects', id);
    if (!row || (pilotProject() && (id !== pilotProject() || row.fields['演示数据'] !== true)))
      throw new NotFoundException('项目不存在。');
    const roster = includeOwner ? await loadProjectDispatch(this.base, [row]) : undefined;
    const dispatch = roster?.results.get(row.record_id);
    const owner = dispatch ? staffFrom(roster?.staff.get(dispatch.personIds[0])) : undefined;
    const latitude = Number(text(row.fields['签到纬度']) || NaN);
    const longitude = Number(text(row.fields['签到经度']) || NaN);
    const radius = Number(text(row.fields['签到半径（米）']) || NaN);
    return {
      id, name: text(row.fields['项目名称']), address: text(row.fields['详细地址']),
      owner, ownerSource: dispatch?.source,
      profile: {
        number: text(row.fields['项目编号']), status: text(row.fields['项目状态']),
        responsibility: text(row.fields['接单责任归属']), serviceScope: text(row.fields['服务范围说明']),
      },
      checkInRadius: Number.isFinite(radius) && radius > 0 ? radius : undefined,
      site: Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180 && radius > 0 ?
        { latitude, longitude, radius } : undefined,
    };
  }
}
