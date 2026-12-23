import { normalizeDebugMode } from '@shared/delivery-source/debug-mode';
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  DRIZZLE_DATABASE,
  type PostgresJsDatabase,
} from '@lark-apaas/fullstack-nestjs-core';
import { and, desc, eq, inArray, isNotNull, like, or, sql, type SQL } from 'drizzle-orm';

import {
  contact,
  contract,
  customer,
  device,
  serviceGrid,
  serviceProject,
  serviceProvider,
  staff,
  ticket,
} from '../../database/schema';
import {
  CONTRACT_STATUSES,
  DELIVERY_NODES,
  DEVICE_STATUSES,
  DOC_TYPES,
  PROJECT_SOURCES,
  PROJECT_STATUS_LABELS,
  TICKET_PRIORITIES,
  TICKET_SOURCES,
  TICKET_STATUSES,
  TICKET_TYPES,
  WARRANTY_START_RULES,
  WARRANTY_STATES,
  isProjectStatus,
} from '@shared/delivery-source/api.interface';
import type {
  Contract,
  Device,
  PageResponse,
  Project,
  ProjectStatus,
  TicketItem,
} from '@shared/delivery-source/api.interface';

import type {
  CreateProjectDto,
  ProjectQueryDto,
  UpdateProjectDto,
} from './project.dto';

type ProjectRow = typeof serviceProject.$inferSelect;

interface ProjectRelatedCounts {
  devices: Map<string, number>;
  contracts: Map<string, number>;
  tickets: Map<string, number>;
}

const STATUS_TRANSITIONS: Record<ProjectStatus, ProjectStatus[]> = {
  lead: ['active', 'disabled'],
  active: ['building', 'disabled'],
  building: ['operating', 'disabled'],
  operating: ['disabled'],
  disabled: ['lead', 'active', 'building', 'operating'],
};

const narrowEnum = <T extends string>(
  value: string | null,
  allowed: readonly T[],
  fallback: T,
): T => {
  if (value !== null && (allowed as readonly string[]).includes(value)) {
    return value as T;
  }
  return fallback;
};

const narrowNullableEnum = <T extends string>(
  value: string | null,
  allowed: readonly T[],
): T | null => {
  if (value !== null && (allowed as readonly string[]).includes(value)) {
    return value as T;
  }
  return null;
};

const toIso = (value: Date | null): string | null =>
  value ? value.toISOString() : null;

const uniqueIds = (values: (string | null)[]): string[] => {
  const ids = new Set<string>();
  values.forEach((value: string | null) => {
    if (value) ids.add(value);
  });
  return Array.from(ids);
};

const countMap = (
  rows: { projectId: string | null; value: number }[],
): Map<string, number> => {
  const map = new Map<string, number>();
  rows.forEach((row: { projectId: string | null; value: number }) => {
    if (row.projectId) map.set(row.projectId, Number(row.value));
  });
  return map;
};

@Injectable()
export class ProjectService {
  constructor(
    @Inject(DRIZZLE_DATABASE)
    private readonly db: PostgresJsDatabase,
  ) {}

  async listProjects(query: ProjectQueryDto): Promise<PageResponse<Project>> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const conditions: SQL[] = [];

    if (query.status && isProjectStatus(query.status)) {
      conditions.push(eq(serviceProject.status, query.status));
    }

    const keyword = query.keyword?.trim();
    if (keyword) {
      const pattern = `%${keyword}%`;
      const keywordCondition = or(
        like(serviceProject.name, pattern),
        like(serviceProject.projectNo, pattern),
        like(serviceProject.address, pattern),
        like(serviceProject.province, pattern),
        like(serviceProject.city, pattern),
        like(serviceProject.district, pattern),
      );
      if (keywordCondition) conditions.push(keywordCondition);
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const [rows, totalRows] = await Promise.all([
      this.db
        .select()
        .from(serviceProject)
        .where(whereClause)
        .orderBy(desc(serviceProject.createdAt))
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      this.db
        .select({ value: sql<number>`count(*)::int` })
        .from(serviceProject)
        .where(whereClause),
    ]);

    const items = await this.buildProjects(rows);
    return {
      items,
      total: Number(totalRows[0]?.value ?? 0),
      page,
      pageSize,
    };
  }

  async getProject(id: string): Promise<Project> {
    return this.loadProject(id);
  }

  async createProject(dto: CreateProjectDto): Promise<Project> {
    const projectNo = await this.generateProjectNo();
    const gridStaffId = dto.gridId
      ? await this.resolveGridStaffId(dto.gridId)
      : null;

    try {
      const inserted = await this.db
        .insert(serviceProject)
        .values({
          projectNo,
          name: dto.name.trim(),
          province: dto.province ?? null,
          city: dto.city ?? null,
          district: dto.district ?? null,
          address: dto.address.trim(),
          customerId: dto.customerId ?? null,
          managerContactId: dto.managerContactId ?? null,
          siteContactId: dto.siteContactId ?? null,
          status: dto.status ?? 'lead',
          needSiteVisit: dto.needSiteVisit ?? true,
          gridId: dto.gridId ?? null,
          gridStaffId,
          warrantyStartRule: dto.warrantyStartRule ?? null,
          projectTags: dto.projectTags ?? null,
          remark: dto.remark ?? null,
        })
        .returning({ id: serviceProject.id });
      const created = inserted[0];
      if (!created) {
        throw new ConflictException('项目创建失败，请稍后重试');
      }
      return await this.loadProject(created.id);
    } catch (error) {
      throw this.toDbException(error);
    }
  }

  async updateProject(id: string, dto: UpdateProjectDto): Promise<Project> {
    const patch: Partial<typeof serviceProject.$inferInsert> = {};

    if (dto.name !== undefined) patch.name = dto.name.trim();
    if (dto.address !== undefined) patch.address = dto.address.trim();
    if (dto.province !== undefined) patch.province = dto.province;
    if (dto.city !== undefined) patch.city = dto.city;
    if (dto.district !== undefined) patch.district = dto.district;
    if (dto.customerId !== undefined) patch.customerId = dto.customerId;
    if (dto.managerContactId !== undefined) {
      patch.managerContactId = dto.managerContactId;
    }
    if (dto.siteContactId !== undefined) {
      patch.siteContactId = dto.siteContactId;
    }
    if (dto.status !== undefined && isProjectStatus(dto.status)) {
      patch.status = dto.status;
    }
    if (dto.needSiteVisit !== undefined) patch.needSiteVisit = dto.needSiteVisit;
    if (dto.warrantyStartRule !== undefined) {
      patch.warrantyStartRule = dto.warrantyStartRule;
    }
    if (dto.remark !== undefined) patch.remark = dto.remark;
    if (dto.projectTags !== undefined) patch.projectTags = dto.projectTags;
    if (dto.gridId !== undefined) {
      patch.gridId = dto.gridId;
      patch.gridStaffId = dto.gridId
        ? await this.resolveGridStaffId(dto.gridId)
        : null;
    }

    if (Object.keys(patch).length === 0) {
      throw new BadRequestException('没有需要更新的字段');
    }

    try {
      const updated = await this.db
        .update(serviceProject)
        .set(patch)
        .where(eq(serviceProject.id, id))
        .returning({ id: serviceProject.id });
      if (updated.length === 0) {
        throw new NotFoundException('项目不存在');
      }
      return await this.loadProject(id);
    } catch (error) {
      throw this.toDbException(error);
    }
  }

  async deleteProject(id: string): Promise<void> {
    const deleted = await this.db
      .delete(serviceProject)
      .where(eq(serviceProject.id, id))
      .returning({ id: serviceProject.id });
    if (deleted.length === 0) {
      throw new NotFoundException('项目不存在');
    }
  }

  async changeStatus(
    id: string,
    target: 'lead' | 'active' | 'building' | 'operating' | 'disabled',
  ): Promise<Project> {
    const rows = await this.db
      .select({ status: serviceProject.status })
      .from(serviceProject)
      .where(eq(serviceProject.id, id))
      .limit(1);
    const row = rows[0];
    if (!row) {
      throw new NotFoundException('项目不存在');
    }

    const current: ProjectStatus = isProjectStatus(row.status)
      ? row.status
      : 'lead';
    if (current === target) {
      return this.loadProject(id);
    }
    if (!STATUS_TRANSITIONS[current].includes(target)) {
      throw new BadRequestException(
        `项目状态不能从「${PROJECT_STATUS_LABELS[current]}」流转到「${PROJECT_STATUS_LABELS[target]}」`,
      );
    }

    const updated = await this.db
      .update(serviceProject)
      .set({ status: target })
      .where(eq(serviceProject.id, id))
      .returning({ id: serviceProject.id });
    if (updated.length === 0) {
      throw new NotFoundException('项目不存在');
    }
    return this.loadProject(id);
  }

  async listContractsByProject(projectId: string): Promise<Contract[]> {
    const project = await this.loadProjectBrief(projectId);
    const linkedTicketRows = await this.db
      .select({ contractId: ticket.contractId })
      .from(ticket)
      .where(and(eq(ticket.projectId, projectId), isNotNull(ticket.contractId)));
    const linkedContractIds = uniqueIds(linkedTicketRows.map((row: { contractId: string | null }) => row.contractId));
    const scope = linkedContractIds.length > 0
      ? or(eq(contract.projectId, projectId), inArray(contract.id, linkedContractIds))
      : eq(contract.projectId, projectId);
    const rows = await this.db
      .select()
      .from(contract)
      .where(scope)
      .orderBy(desc(contract.createdAt))
      .limit(50);
    const customerNames = await this.loadCustomerNames(
      uniqueIds(rows.map((row) => row.customerId)),
    );

    return rows.map((row) => ({
      id: row.id,
      docNo: row.docNo,
      docType: narrowEnum(row.docType, DOC_TYPES, 'opportunity'),
      title: row.title,
      customerId: row.customerId ?? null,
      customerName: row.customerId
        ? customerNames.get(row.customerId) ?? null
        : null,
      projectId: row.projectId ?? null,
      projectName: project.name,
      projectLocation: row.projectLocation ?? null,
      needSiteVisit: row.needSiteVisit,
      debugMode: normalizeDebugMode(row.debugMode) ?? 'onsite',
      needConstruction: row.needConstruction,
      warrantyStartRule: narrowEnum(
        row.warrantyStartRule,
        WARRANTY_START_RULES,
        'after_acceptance',
      ),
      warrantyMonths: row.warrantyMonths,
      amount: row.amount ?? null,
      status: narrowEnum(row.status, CONTRACT_STATUSES, 'draft'),
      orderNo: row.orderNo ?? null,
      crmDocId: row.crmDocId ?? null,
      remark: row.remark ?? null,
      createdAt: row.createdAt.toISOString(),
    }));
  }

  async listDevicesByProject(projectId: string): Promise<Device[]> {
    const project = await this.loadProjectBrief(projectId);
    const rows = await this.db
      .select()
      .from(device)
      .where(eq(device.projectId, projectId))
      .orderBy(desc(device.createdAt))
      .limit(200);

    return rows.map((row) => ({
      id: row.id,
      sn: row.sn,
      name: row.name,
      model: row.model ?? null,
      projectId: row.projectId ?? null,
      projectName: project.name,
      contractId: row.contractId ?? null,
      status: narrowEnum(row.status, DEVICE_STATUSES, 'in_use'),
      warrantyStart: row.warrantyStart ?? null,
      warrantyEnd: row.warrantyEnd ?? null,
      warrantyState: narrowNullableEnum(row.warrantyState, WARRANTY_STATES),
      maintenanceEnd: row.maintenanceEnd ?? null,
      lastRepairAt: toIso(row.lastRepairAt),
      installedAt: row.installedAt ?? null,
      partsBom: row.partsBom ?? null,
      createdAt: row.createdAt.toISOString(),
    }));
  }

  async listTicketsByProject(projectId: string): Promise<TicketItem[]> {
    const project = await this.loadProjectBrief(projectId);
    const rows = await this.db
      .select()
      .from(ticket)
      .where(eq(ticket.projectId, projectId))
      .orderBy(desc(ticket.createdAt))
      .limit(100);

    const [customerNames, staffNames, providerNames] = await Promise.all([
      this.loadCustomerNames(uniqueIds(rows.map((row) => row.customerId))),
      this.loadStaffNames(uniqueIds(rows.map((row) => row.handlerStaffId))),
      this.loadProviderNames(uniqueIds(rows.map((row) => row.providerId))),
    ]);

    return rows.map((row) => ({
      id: row.id,
      ticketNo: row.ticketNo,
      title: row.title,
      ticketType: narrowEnum(row.ticketType, TICKET_TYPES, 'aftersales'),
      source: narrowNullableEnum(row.source, TICKET_SOURCES),
      status: narrowEnum(row.status, TICKET_STATUSES, 'pending_dispatch'),
      priority: narrowEnum(row.priority, TICKET_PRIORITIES, 'P2'),
      projectId: row.projectId ?? null,
      projectName: project.name,
      customerId: row.customerId ?? null,
      customerName: row.customerId
        ? customerNames.get(row.customerId) ?? null
        : null,
      contactName: row.contactName ?? null,
      contactPhone: row.contactPhone ?? null,
      handlerStaffId: row.handlerStaffId ?? null,
      handlerStaffName: row.handlerStaffId
        ? staffNames.get(row.handlerStaffId) ?? null
        : null,
      providerId: row.providerId ?? null,
      providerName: row.providerId
        ? providerNames.get(row.providerId) ?? null
        : null,
      currentNode: narrowNullableEnum(row.currentNode, DELIVERY_NODES),
      expectAt: toIso(row.expectAt),
      appointmentAt: toIso(row.appointmentAt),
      inWarranty: narrowNullableEnum(row.inWarranty, WARRANTY_STATES),
      closedAt: toIso(row.closedAt),
      createdAt: row.createdAt.toISOString(),
    }));
  }

  private async loadProjectBrief(
    id: string,
  ): Promise<{ id: string; name: string }> {
    const rows = await this.db
      .select({ id: serviceProject.id, name: serviceProject.name })
      .from(serviceProject)
      .where(eq(serviceProject.id, id))
      .limit(1);
    const row = rows[0];
    if (!row) {
      throw new NotFoundException('项目不存在');
    }
    return row;
  }

  private async loadProject(id: string): Promise<Project> {
    const rows = await this.db
      .select()
      .from(serviceProject)
      .where(eq(serviceProject.id, id))
      .limit(1);
    const row = rows[0];
    if (!row) {
      throw new NotFoundException('项目不存在');
    }
    const projects = await this.buildProjects([row]);
    return projects[0];
  }

  private async buildProjects(rows: ProjectRow[]): Promise<Project[]> {
    if (rows.length === 0) return [];
    const ids = rows.map((row: ProjectRow) => row.id);

    const [counts, customerNames, contactNames, gridInfo, staffNames] =
      await Promise.all([
        this.loadRelatedCounts(ids),
        this.loadCustomerNames(uniqueIds(rows.map((row) => row.customerId))),
        this.loadContactNames(
          uniqueIds(
            rows.flatMap((row) => [row.managerContactId, row.siteContactId]),
          ),
        ),
        this.loadGridInfo(uniqueIds(rows.map((row) => row.gridId))),
        this.loadStaffNames(uniqueIds(rows.map((row) => row.gridStaffId))),
      ]);

    return rows.map((row: ProjectRow) => {
      const grid = row.gridId ? gridInfo.get(row.gridId) : undefined;
      const status: ProjectStatus = isProjectStatus(row.status)
        ? row.status
        : 'lead';
      return {
        id: row.id,
        projectNo: row.projectNo,
        name: row.name,
        province: row.province ?? null,
        city: row.city ?? null,
        district: row.district ?? null,
        address: row.address,
        customerId: row.customerId ?? null,
        customerName: row.customerId
          ? customerNames.get(row.customerId) ?? null
          : null,
        managerContactId: row.managerContactId ?? null,
        managerContactName: row.managerContactId
          ? contactNames.get(row.managerContactId) ?? null
          : null,
        siteContactId: row.siteContactId ?? null,
        siteContactName: row.siteContactId
          ? contactNames.get(row.siteContactId) ?? null
          : null,
        status,
        needSiteVisit: row.needSiteVisit,
        gridId: row.gridId ?? null,
        gridName: grid?.name ?? null,
        gridStaffId: row.gridStaffId ?? null,
        gridStaffName: row.gridStaffId
          ? staffNames.get(row.gridStaffId) ?? null
          : null,
        warrantyStartRule: narrowNullableEnum(
          row.warrantyStartRule,
          WARRANTY_START_RULES,
        ),
        source: narrowNullableEnum(row.source, PROJECT_SOURCES),
        projectTags: row.projectTags ?? null,
        remark: row.remark ?? null,
        deviceCount: counts.devices.get(row.id) ?? 0,
        contractCount: counts.contracts.get(row.id) ?? 0,
        ticketCount: counts.tickets.get(row.id) ?? 0,
        createdAt: row.createdAt.toISOString(),
      };
    });
  }

  private async loadRelatedCounts(
    projectIds: string[],
  ): Promise<ProjectRelatedCounts> {
    if (projectIds.length === 0) {
      return {
        devices: new Map<string, number>(),
        contracts: new Map<string, number>(),
        tickets: new Map<string, number>(),
      };
    }
    const [deviceRows, contractRows, ticketRows, ticketContractRows] = await Promise.all([
      this.db
        .select({
          projectId: device.projectId,
          value: sql<number>`count(*)::int`,
        })
        .from(device)
        .where(inArray(device.projectId, projectIds))
        .groupBy(device.projectId),
      this.db
        .select({ projectId: contract.projectId, id: contract.id })
        .from(contract)
        .where(inArray(contract.projectId, projectIds)),
      this.db
        .select({
          projectId: ticket.projectId,
          value: sql<number>`count(*)::int`,
        })
        .from(ticket)
        .where(inArray(ticket.projectId, projectIds))
        .groupBy(ticket.projectId),
      this.db
        .select({ projectId: ticket.projectId, contractId: ticket.contractId })
        .from(ticket)
        .where(and(inArray(ticket.projectId, projectIds), isNotNull(ticket.contractId))),
    ]);
    const contractIdsByProject = new Map<string, Set<string>>();
    const addProjectContract = (projectId: string | null, contractId: string | null) => {
      if (!projectId || !contractId) return;
      const current = contractIdsByProject.get(projectId) ?? new Set<string>();
      current.add(contractId);
      contractIdsByProject.set(projectId, current);
    };
    contractRows.forEach((row: { projectId: string | null; id: string }) => addProjectContract(row.projectId, row.id));
    ticketContractRows.forEach((row: { projectId: string | null; contractId: string | null }) => addProjectContract(row.projectId, row.contractId));
    const contractCounts = new Map<string, number>();
    contractIdsByProject.forEach((contractIds: Set<string>, projectId: string) => {
      contractCounts.set(projectId, contractIds.size);
    });
    return {
      devices: countMap(deviceRows),
      contracts: contractCounts,
      tickets: countMap(ticketRows),
    };
  }

  private async loadCustomerNames(ids: string[]): Promise<Map<string, string>> {
    if (ids.length === 0) return new Map<string, string>();
    const rows = await this.db
      .select({ id: customer.id, name: customer.name })
      .from(customer)
      .where(inArray(customer.id, ids));
    return new Map(rows.map((row) => [row.id, row.name]));
  }

  private async loadContactNames(ids: string[]): Promise<Map<string, string>> {
    if (ids.length === 0) return new Map<string, string>();
    const rows = await this.db
      .select({ id: contact.id, name: contact.name })
      .from(contact)
      .where(inArray(contact.id, ids));
    return new Map(rows.map((row) => [row.id, row.name]));
  }

  private async loadStaffNames(ids: string[]): Promise<Map<string, string>> {
    if (ids.length === 0) return new Map<string, string>();
    const rows = await this.db
      .select({ id: staff.id, name: staff.name })
      .from(staff)
      .where(inArray(staff.id, ids));
    return new Map(rows.map((row) => [row.id, row.name]));
  }

  private async loadProviderNames(ids: string[]): Promise<Map<string, string>> {
    if (ids.length === 0) return new Map<string, string>();
    const rows = await this.db
      .select({ id: serviceProvider.id, name: serviceProvider.name })
      .from(serviceProvider)
      .where(inArray(serviceProvider.id, ids));
    return new Map(rows.map((row) => [row.id, row.name]));
  }

  private async loadGridInfo(
    ids: string[],
  ): Promise<Map<string, { name: string; staffId: string | null }>> {
    if (ids.length === 0) {
      return new Map<string, { name: string; staffId: string | null }>();
    }
    const rows = await this.db
      .select({
        id: serviceGrid.id,
        name: serviceGrid.name,
        staffId: serviceGrid.staffId,
      })
      .from(serviceGrid)
      .where(inArray(serviceGrid.id, ids));
    return new Map(
      rows.map((row) => [
        row.id,
        { name: row.name, staffId: row.staffId ?? null },
      ]),
    );
  }

  private async resolveGridStaffId(gridId: string): Promise<string | null> {
    const rows = await this.db
      .select({ staffId: serviceGrid.staffId })
      .from(serviceGrid)
      .where(eq(serviceGrid.id, gridId))
      .limit(1);
    const row = rows[0];
    if (!row) {
      throw new BadRequestException('所选服务网格不存在');
    }
    return row.staffId ?? null;
  }

  private async generateProjectNo(): Promise<string> {
    const shanghaiNow = new Date(Date.now() + 8 * 60 * 60 * 1000);
    const year = shanghaiNow.getUTCFullYear();
    const month = String(shanghaiNow.getUTCMonth() + 1).padStart(2, '0');
    const prefix = `PRJ-${year}${month}-`;
    const rows = await this.db
      .select({ projectNo: serviceProject.projectNo })
      .from(serviceProject)
      .where(like(serviceProject.projectNo, `${prefix}%`));

    const maxSeq = rows.reduce((max: number, row: { projectNo: string }) => {
      const seq = Number(row.projectNo.slice(prefix.length));
      return Number.isFinite(seq) && seq > max ? seq : max;
    }, 0);

    return `${prefix}${String(maxSeq + 1).padStart(3, '0')}`;
  }

  private toDbException(error: unknown): unknown {
    let current: unknown = error;
    for (let depth = 0; depth < 5; depth += 1) {
      if (!current || typeof current !== 'object') break;
      const candidate = current as { code?: string; cause?: unknown };
      if (candidate.code === '23505') {
        return new ConflictException('项目名称或项目编号已存在，请调整后重试');
      }
      current = candidate.cause;
    }
    return error;
  }
}
