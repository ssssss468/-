import { normalizeDebugMode } from '@shared/delivery-source/debug-mode';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  DRIZZLE_DATABASE,
  type PostgresJsDatabase,
} from '@lark-apaas/fullstack-nestjs-core';
import { and, asc, count, desc, eq, inArray, like, ne, notLike, or, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import {
  ACTIVE_STATUSES,
  ADMISSION_STATUSES,
  BUSY_STATUSES,
  CONTRACT_STATUSES,
  CUSTOMER_NATURES,
  CUSTOMER_TYPES,
  DEVICE_STATUSES,
  DOC_TYPES,
  PROJECT_SOURCES,
  PROJECT_STATUSES,
  PROVIDER_RATINGS,
  PROVIDER_TYPES,
  STAFF_TYPES,
  WARRANTY_START_RULES,
} from '@shared/delivery-source/api.interface';
import type {
  ActiveStatus,
  AdmissionStatus,
  Contact,
  Contract,
  ContractStatus,
  Customer,
  Device,
  DeviceStatus,
  DocType,
  Grid,
  PageResponse,
  Project,
  Provider,
  ProviderType,
  Staff,
  StaffType,
  WarrantyStartRule,
} from '@shared/delivery-source/api.interface';
import {
  contact,
  contract,
  customer,
  device,
  serviceGrid,
  serviceProject,
  serviceProvider,
  staff,
} from '../../database/schema';
import type {
  ArchiveQueryDto,
  ArchiveStatusDto,
  ContractQueryDto,
  DeviceStatusDto,
  SaveContactDto,
  SaveContractDto,
  SaveCustomerDto,
  SaveDeviceDto,
  SaveGridDto,
  SaveProviderDto,
  SaveStaffDto,
} from './archive.dto';

export interface ArchiveWriteResult {
  id: string;
}

const gridStaffMember = alias(staff, 'grid_staff_member');
const gridBackupStaffMember = alias(staff, 'grid_backup_staff_member');

const pickEnum = <T extends string>(
  values: readonly T[],
  value: string | null | undefined,
): T | null => {
  if (typeof value !== 'string') return null;
  return (values as readonly string[]).includes(value) ? (value as T) : null;
};

const pickRequiredEnum = <T extends string>(
  values: readonly T[],
  value: string | null | undefined,
  fallback: T,
): T => pickEnum(values, value) ?? fallback;

const textOrNull = (value?: string | null): string | null => {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
};

const toStringArray = (value: unknown): string[] | null => {
  if (!Array.isArray(value)) return null;
  return value.filter((item): item is string => typeof item === 'string');
};

const numberOrNull = (value: string | null | undefined): number | null => {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

const findPgCode = (error: unknown): string | null => {
  let current: unknown = error;
  for (let depth = 0; depth < 5 && current; depth += 1) {
    const candidate = current as { code?: unknown; cause?: unknown };
    if (typeof candidate.code === 'string') return candidate.code;
    current = candidate.cause;
  }
  return null;
};

const formatYearMonth = (now: Date): string =>
  `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;

const nextBusinessNo = (
  base: string,
  numbers: string[],
  now: Date = new Date(),
): string => {
  const prefix = `${base}-${formatYearMonth(now)}-`;
  const maxSequence = numbers.reduce((max, no) => {
    if (!no.startsWith(prefix)) return max;
    const sequence = Number(no.slice(prefix.length));
    if (!Number.isFinite(sequence) || sequence <= max) return max;
    return sequence;
  }, 0);
  return `${prefix}${String(maxSequence + 1).padStart(3, '0')}`;
};

const normalizePaging = (
  page?: number,
  pageSize?: number,
): { page: number; pageSize: number; offset: number } => {
  const safePage = page && page > 0 ? page : 1;
  const safePageSize = pageSize && pageSize > 0 ? pageSize : 10;
  return {
    page: safePage,
    pageSize: safePageSize,
    offset: (safePage - 1) * safePageSize,
  };
};

const mapCustomerRow = (row: typeof customer.$inferSelect): Customer => ({
  id: row.id,
  customerNo: row.customerNo,
  name: row.name,
  nature: pickEnum(CUSTOMER_NATURES, row.nature),
  customerType: pickEnum(CUSTOMER_TYPES, row.customerType),
  province: row.province ?? null,
  city: row.city ?? null,
  district: row.district ?? null,
  dealerRoles: row.dealerRoles ?? null,
  crmCustomerId: row.crmCustomerId ?? null,
  status: pickRequiredEnum<ActiveStatus>(ACTIVE_STATUSES, row.status, 'active'),
  remark: row.remark ?? null,
  createdAt: row.createdAt.toISOString(),
});

const mapContactRow = (
  row: typeof contact.$inferSelect,
  customerName: string | null,
): Contact => ({
  id: row.id,
  contactNo: row.contactNo,
  name: row.name,
  phone: row.phone,
  customerId: row.customerId ?? null,
  customerName,
  projectIds: toStringArray(row.projectIds),
  role: row.role ?? null,
  businessRoles: row.businessRoles ?? null,
  isSystemUser: row.isSystemUser,
  systemAccount: row.systemAccount ?? null,
  status: pickRequiredEnum<ActiveStatus>(ACTIVE_STATUSES, row.status, 'active'),
  createdAt: row.createdAt.toISOString(),
});

const mapContractRow = (
  row: typeof contract.$inferSelect,
  customerName: string | null,
  projectName: string | null,
): Contract => ({
  id: row.id,
  docNo: row.docNo,
  docType: pickRequiredEnum<DocType>(DOC_TYPES, row.docType, 'opportunity'),
  title: row.title,
  customerId: row.customerId ?? null,
  customerName,
  projectId: row.projectId ?? null,
  projectName,
  projectLocation: row.projectLocation ?? null,
  needSiteVisit: row.needSiteVisit,
  debugMode: normalizeDebugMode(row.debugMode) ?? 'onsite',
  needConstruction: row.needConstruction,
  warrantyStartRule: pickRequiredEnum<WarrantyStartRule>(
    WARRANTY_START_RULES,
    row.warrantyStartRule,
    'after_acceptance',
  ),
  warrantyMonths: row.warrantyMonths,
  amount: row.amount ?? null,
  status: pickRequiredEnum<ContractStatus>(CONTRACT_STATUSES, row.status, 'draft'),
  orderNo: row.orderNo ?? null,
  crmDocId: row.crmDocId ?? null,
  remark: row.remark ?? null,
  createdAt: row.createdAt.toISOString(),
});

const mapDeviceRow = (
  row: typeof device.$inferSelect,
  projectName: string | null,
): Device => ({
  createdAt: row.createdAt.toISOString(),
  id: row.id,
  sn: row.sn,
  name: row.name,
  model: row.model ?? null,
  projectId: row.projectId ?? null,
  projectName,
  contractId: row.contractId ?? null,
  status: pickRequiredEnum<DeviceStatus>(DEVICE_STATUSES, row.status, 'in_use'),
  warrantyStart: row.warrantyStart ?? null,
  warrantyEnd: row.warrantyEnd ?? null,
  warrantyState:
    row.warrantyState === 'in_warranty' || row.warrantyState === 'out_of_warranty'
      ? row.warrantyState
      : null,
  maintenanceEnd: row.maintenanceEnd ?? null,
  lastRepairAt: row.lastRepairAt ? row.lastRepairAt.toISOString() : null,
  installedAt: row.installedAt ?? null,
  partsBom: row.partsBom ?? null,
});

const mapGridRow = (
  row: typeof serviceGrid.$inferSelect,
  staffName: string | null,
  backupStaffName: string | null,
): Grid => ({
  createdAt: row.createdAt.toISOString(),
  id: row.id,
  gridNo: row.gridNo,
  province: row.province,
  city: row.city,
  district: row.district,
  name: row.name,
  staffId: row.staffId ?? null,
  staffName,
  backupStaffId: row.backupStaffId ?? null,
  backupStaffName,
  isHq: row.isHq,
  status: pickRequiredEnum<ActiveStatus>(
    ACTIVE_STATUSES, row.status === 'inactive' ? 'disabled' : row.status, 'active',
  ),
});

const mapStaffRow = (
  row: typeof staff.$inferSelect,
  providerName: string | null,
  gridName: string | null,
): Staff => ({
  createdAt: row.createdAt.toISOString(),
  id: row.id,
  staffNo: row.staffNo,
  name: row.name,
  phone: row.phone,
  staffType: pickRequiredEnum<StaffType>(STAFF_TYPES, row.staffType, 'internal_service'),
  providerId: row.providerId ?? null,
  providerName,
  department: row.department ?? null,
  gridId: row.gridId ?? null,
  gridName,
  skills: row.skills ?? null,
  productCategories: row.productCategories ?? null,
  serviceRegion: row.serviceRegion ?? null,
  commonLocation: row.commonLocation ?? null,
  score: numberOrNull(row.score),
  busyStatus: pickEnum(BUSY_STATUSES, row.busyStatus),
  platformUserId: row.platformUserId ?? null,
  staffSource: row.staffSource === 'construction_management' ? 'construction_management' : 'internal',
  status: pickRequiredEnum<ActiveStatus>(
    ACTIVE_STATUSES, row.status === 'inactive' ? 'disabled' : row.status, 'active',
  ),
});

const mapProviderRow = (
  row: typeof serviceProvider.$inferSelect,
  engineerCount: number,
): Provider => ({
  createdAt: row.createdAt.toISOString(),
  id: row.id,
  providerNo: row.providerNo,
  name: row.name,
  providerType: pickRequiredEnum<ProviderType>(
    PROVIDER_TYPES,
    row.providerType,
    'construction_unit',
  ),
  admissionStatus: pickRequiredEnum<AdmissionStatus>(
    ADMISSION_STATUSES,
    row.admissionStatus === 'admitted' ? 'approved' : row.admissionStatus,
    'pending',
  ),
  qualificationUrl: row.qualificationUrl ?? null,
  constructionTypes: row.constructionTypes ?? null,
  serviceRegion: row.serviceRegion ?? null,
  gridIds: toStringArray(row.gridIds),
  engineerCount,
  avgScore: numberOrNull(row.avgScore),
  settlementAccount: row.settlementAccount ?? null,
  invoiceInfo: row.invoiceInfo ?? null,
  rating: pickEnum(PROVIDER_RATINGS, row.rating),
  status: pickRequiredEnum<ActiveStatus>(
    ACTIVE_STATUSES, row.status === 'inactive' ? 'disabled' : row.status, 'active',
  ),
});

const mapProjectRow = (
  row: typeof serviceProject.$inferSelect,
  customerName: string | null,
): Project => ({
  id: row.id,
  projectNo: row.projectNo,
  name: row.name,
  province: row.province ?? null,
  city: row.city ?? null,
  district: row.district ?? null,
  address: row.address,
  customerId: row.customerId ?? null,
  customerName,
  managerContactId: row.managerContactId ?? null,
  managerContactName: null,
  siteContactId: row.siteContactId ?? null,
  siteContactName: null,
  status: pickRequiredEnum(PROJECT_STATUSES, row.status, 'lead'),
  needSiteVisit: row.needSiteVisit,
  gridId: row.gridId ?? null,
  gridName: null,
  gridStaffId: row.gridStaffId ?? null,
  gridStaffName: null,
  warrantyStartRule: pickEnum(WARRANTY_START_RULES, row.warrantyStartRule),
  source: pickEnum(PROJECT_SOURCES, row.source),
  projectTags: row.projectTags ?? null,
  deviceCount: 0,
  contractCount: 0,
  ticketCount: 0,
  createdAt: row.createdAt.toISOString(),
});

@Injectable()
export class ArchiveService {
  constructor(
    @Inject(DRIZZLE_DATABASE)
    private readonly db: PostgresJsDatabase,
  ) {}

  private async insertWithNumberRetry(
    insert: () => Promise<ArchiveWriteResult>,
    conflictMessage: string,
  ): Promise<ArchiveWriteResult> {
    const maxAttempts = 3;
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        return await insert();
      } catch (error) {
        if (findPgCode(error) !== '23505') throw error;
        if (attempt === maxAttempts) throw new ConflictException(conflictMessage);
      }
    }
    throw new ConflictException(conflictMessage);
  }

  private async nextNo(
    numbers: string[],
    base: string,
  ): Promise<string> {
    return nextBusinessNo(base, numbers);
  }

  // ==================== 客户 ====================
  async listCustomers(query: ArchiveQueryDto): Promise<PageResponse<Customer>> {
    const { page, pageSize, offset } = normalizePaging(query.page, query.pageSize);
    const conditions: SQL[] = [];
    if (query.keyword && query.keyword.trim() !== '') {
      const pattern = `%${query.keyword.trim()}%`;
      const keywordWhere = or(
        like(customer.customerNo, pattern),
        like(customer.name, pattern),
      );
      if (keywordWhere) conditions.push(keywordWhere);
    }
    if (query.status) conditions.push(eq(customer.status, query.status));
    const where = conditions.length > 0 ? and(...conditions) : undefined;

    const [rows, totalRows] = await Promise.all([
      this.db
        .select()
        .from(customer)
        .where(where)
        .orderBy(desc(customer.createdAt))
        .limit(pageSize)
        .offset(offset),
      this.db.select({ value: count() }).from(customer).where(where),
    ]);

    return {
      items: rows.map(mapCustomerRow),
      total: Number(totalRows[0]?.value ?? 0),
      page,
      pageSize,
    };
  }

  async listCustomerOptions(): Promise<Customer[]> {
    const rows = await this.db
      .select()
      .from(customer)
      .where(eq(customer.status, 'active'))
      .orderBy(asc(customer.name));
    return rows.map(mapCustomerRow);
  }

  async createCustomer(dto: SaveCustomerDto): Promise<ArchiveWriteResult> {
    const name = dto.name.trim();
    const duplicated = await this.db
      .select({ id: customer.id })
      .from(customer)
      .where(eq(customer.name, name))
      .limit(1);
    if (duplicated.length > 0) throw new ConflictException('客户名称已存在');

    return this.insertWithNumberRetry(async () => {
      const existing = await this.db
        .select({ no: customer.customerNo })
        .from(customer)
        .where(like(customer.customerNo, `CUST-${formatYearMonth(new Date())}-%`));
      const customerNo = await this.nextNo(
        existing.map((row) => row.no),
        'CUST',
      );
      const created = await this.db
        .insert(customer)
        .values({
          customerNo,
          name,
          nature: dto.nature ?? null,
          customerType: dto.customerType ?? null,
          province: textOrNull(dto.province),
          city: textOrNull(dto.city),
          district: textOrNull(dto.district),
          dealerRoles: textOrNull(dto.dealerRoles),
          crmCustomerId: textOrNull(dto.crmCustomerId),
          status: dto.status ?? 'active',
          remark: textOrNull(dto.remark),
        })
        .returning({ id: customer.id });
      const row = created[0];
      if (!row) throw new BadRequestException('客户创建失败');
      return row;
    }, '客户名称或编号已存在，请刷新后重试');
  }

  async updateCustomer(
    id: string,
    dto: SaveCustomerDto,
  ): Promise<ArchiveWriteResult> {
    const name = dto.name.trim();
    const duplicated = await this.db
      .select({ id: customer.id })
      .from(customer)
      .where(and(eq(customer.name, name), ne(customer.id, id)))
      .limit(1);
    if (duplicated.length > 0) throw new ConflictException('客户名称已存在');

    const patch: Partial<typeof customer.$inferInsert> = {
      name,
      nature: dto.nature ?? null,
      customerType: dto.customerType ?? null,
      province: textOrNull(dto.province),
      city: textOrNull(dto.city),
      district: textOrNull(dto.district),
      dealerRoles: textOrNull(dto.dealerRoles),
      crmCustomerId: textOrNull(dto.crmCustomerId),
      remark: textOrNull(dto.remark),
    };
    if (dto.status !== undefined) patch.status = dto.status;

    const updated = await this.db
      .update(customer)
      .set(patch)
      .where(eq(customer.id, id))
      .returning({ id: customer.id });
    const row = updated[0];
    if (!row) throw new NotFoundException('客户不存在');
    return row;
  }

  async updateCustomerStatus(
    id: string,
    dto: ArchiveStatusDto,
  ): Promise<ArchiveWriteResult> {
    const updated = await this.db
      .update(customer)
      .set({ status: dto.status })
      .where(eq(customer.id, id))
      .returning({ id: customer.id });
    const row = updated[0];
    if (!row) throw new NotFoundException('客户不存在');
    return row;
  }

  // ==================== 联系人 ====================
  async listContacts(query: ArchiveQueryDto): Promise<PageResponse<Contact>> {
    const { page, pageSize, offset } = normalizePaging(query.page, query.pageSize);
    const conditions: SQL[] = [];
    if (query.keyword && query.keyword.trim() !== '') {
      const pattern = `%${query.keyword.trim()}%`;
      const keywordWhere = or(
        like(contact.contactNo, pattern),
        like(contact.name, pattern),
        like(contact.phone, pattern),
      );
      if (keywordWhere) conditions.push(keywordWhere);
    }
    if (query.status) conditions.push(eq(contact.status, query.status));
    const where = conditions.length > 0 ? and(...conditions) : undefined;

    const [rows, totalRows] = await Promise.all([
      this.db
        .select({ row: contact, customerName: customer.name })
        .from(contact)
        .leftJoin(customer, eq(contact.customerId, customer.id))
        .where(where)
        .orderBy(desc(contact.createdAt))
        .limit(pageSize)
        .offset(offset),
      this.db
        .select({ value: count() })
        .from(contact)
        .leftJoin(customer, eq(contact.customerId, customer.id))
        .where(where),
    ]);

    return {
      items: rows.map((item) => mapContactRow(item.row, item.customerName)),
      total: Number(totalRows[0]?.value ?? 0),
      page,
      pageSize,
    };
  }

  async createContact(dto: SaveContactDto): Promise<ArchiveWriteResult> {
    const duplicated = await this.db
      .select({ id: contact.id })
      .from(contact)
      .where(eq(contact.phone, dto.phone))
      .limit(1);
    if (duplicated.length > 0) throw new ConflictException('联系人手机号已存在');

    return this.insertWithNumberRetry(async () => {
      const existing = await this.db
        .select({ no: contact.contactNo })
        .from(contact)
        .where(like(contact.contactNo, `CON-${formatYearMonth(new Date())}-%`));
      const contactNo = await this.nextNo(
        existing.map((row) => row.no),
        'CON',
      );
      const created = await this.db
        .insert(contact)
        .values({
          contactNo,
          name: dto.name.trim(),
          phone: dto.phone,
          customerId: dto.customerId ?? null,
          projectIds: dto.projectIds ?? null,
          role: textOrNull(dto.role),
          businessRoles: textOrNull(dto.businessRoles),
          isSystemUser: dto.isSystemUser ?? false,
          systemAccount: textOrNull(dto.systemAccount),
          status: dto.status ?? 'active',
        })
        .returning({ id: contact.id });
      const row = created[0];
      if (!row) throw new BadRequestException('联系人创建失败');
      return row;
    }, '联系人手机号或编号已存在，请刷新后重试');
  }

  async updateContact(
    id: string,
    dto: SaveContactDto,
  ): Promise<ArchiveWriteResult> {
    const duplicated = await this.db
      .select({ id: contact.id })
      .from(contact)
      .where(and(eq(contact.phone, dto.phone), ne(contact.id, id)))
      .limit(1);
    if (duplicated.length > 0) throw new ConflictException('联系人手机号已存在');

    const patch: Partial<typeof contact.$inferInsert> = {
      name: dto.name.trim(),
      phone: dto.phone,
      customerId: dto.customerId ?? null,
      projectIds: dto.projectIds ?? null,
      role: textOrNull(dto.role),
      businessRoles: textOrNull(dto.businessRoles),
      isSystemUser: dto.isSystemUser ?? false,
      systemAccount: textOrNull(dto.systemAccount),
    };
    if (dto.status !== undefined) patch.status = dto.status;

    const updated = await this.db
      .update(contact)
      .set(patch)
      .where(eq(contact.id, id))
      .returning({ id: contact.id });
    const row = updated[0];
    if (!row) throw new NotFoundException('联系人不存在');
    return row;
  }

  async updateContactStatus(
    id: string,
    dto: ArchiveStatusDto,
  ): Promise<ArchiveWriteResult> {
    const updated = await this.db
      .update(contact)
      .set({ status: dto.status })
      .where(eq(contact.id, id))
      .returning({ id: contact.id });
    const row = updated[0];
    if (!row) throw new NotFoundException('联系人不存在');
    return row;
  }

  // ==================== 商机 / 合同 ====================
  async listContracts(query: ContractQueryDto): Promise<PageResponse<Contract>> {
    const { page, pageSize, offset } = normalizePaging(query.page, query.pageSize);
    const conditions: SQL[] = [];
    if (query.keyword && query.keyword.trim() !== '') {
      const pattern = `%${query.keyword.trim()}%`;
      const keywordWhere = or(
        like(contract.docNo, pattern),
        like(contract.title, pattern),
      );
      if (keywordWhere) conditions.push(keywordWhere);
    }
    if (query.docType) conditions.push(eq(contract.docType, query.docType));
    if (query.status) conditions.push(eq(contract.status, query.status));
    const where = conditions.length > 0 ? and(...conditions) : undefined;

    const joinQuery = () =>
      this.db
        .select({
          row: contract,
          customerName: customer.name,
          projectName: serviceProject.name,
        })
        .from(contract)
        .leftJoin(customer, eq(contract.customerId, customer.id))
        .leftJoin(serviceProject, eq(contract.projectId, serviceProject.id));

    const [rows, totalRows] = await Promise.all([
      joinQuery().where(where).orderBy(desc(contract.createdAt)).limit(pageSize).offset(offset),
      this.db
        .select({ value: count() })
        .from(contract)
        .leftJoin(customer, eq(contract.customerId, customer.id))
        .leftJoin(serviceProject, eq(contract.projectId, serviceProject.id))
        .where(where),
    ]);

    return {
      items: rows.map((item) =>
        mapContractRow(item.row, item.customerName, item.projectName),
      ),
      total: Number(totalRows[0]?.value ?? 0),
      page,
      pageSize,
    };
  }

  async listContractOptions(): Promise<Contract[]> {
    const rows = await this.db
      .select({
        row: contract,
        customerName: customer.name,
        projectName: serviceProject.name,
      })
      .from(contract)
      .leftJoin(customer, eq(contract.customerId, customer.id))
      .leftJoin(serviceProject, eq(contract.projectId, serviceProject.id))
      .orderBy(desc(contract.createdAt))
      .limit(200);
    return rows.map((item) =>
      mapContractRow(item.row, item.customerName, item.projectName),
    );
  }

  async createContract(dto: SaveContractDto): Promise<ArchiveWriteResult> {
    return this.insertWithNumberRetry(async () => {
      const existing = await this.db
        .select({ no: contract.docNo })
        .from(contract)
        .where(like(contract.docNo, `DOC-${formatYearMonth(new Date())}-%`));
      const docNo = await this.nextNo(
        existing.map((row) => row.no),
        'DOC',
      );
      const created = await this.db
        .insert(contract)
        .values({
          docNo,
          docType: dto.docType,
          title: dto.title.trim(),
          customerId: dto.customerId ?? null,
          projectId: dto.projectId ?? null,
          projectLocation: textOrNull(dto.projectLocation),
          needSiteVisit: dto.needSiteVisit ?? true,
          debugMode: normalizeDebugMode(dto.debugMode) ?? 'onsite',
          needConstruction: dto.needConstruction ?? false,
          warrantyStartRule: dto.warrantyStartRule ?? 'after_acceptance',
          warrantyMonths: dto.warrantyMonths ?? 12,
          amount: dto.amount !== undefined ? String(dto.amount) : '0',
          status: dto.status ?? 'draft',
          orderNo: textOrNull(dto.orderNo),
          crmDocId: textOrNull(dto.crmDocId),
          remark: textOrNull(dto.remark),
        })
        .returning({ id: contract.id });
      const row = created[0];
      if (!row) throw new BadRequestException('单据创建失败');
      return row;
    }, '单据编号生成冲突，请刷新后重试');
  }

  async updateContract(
    id: string,
    dto: SaveContractDto,
  ): Promise<ArchiveWriteResult> {
    const patch: Partial<typeof contract.$inferInsert> = {
      docType: dto.docType,
      title: dto.title.trim(),
      customerId: dto.customerId ?? null,
      projectId: dto.projectId ?? null,
      projectLocation: textOrNull(dto.projectLocation),
      needSiteVisit: dto.needSiteVisit ?? true,
      debugMode: normalizeDebugMode(dto.debugMode) ?? 'onsite',
      needConstruction: dto.needConstruction ?? false,
      warrantyStartRule: dto.warrantyStartRule ?? 'after_acceptance',
      warrantyMonths: dto.warrantyMonths ?? 12,
      amount: dto.amount !== undefined ? String(dto.amount) : '0',
      orderNo: textOrNull(dto.orderNo),
      crmDocId: textOrNull(dto.crmDocId),
      remark: textOrNull(dto.remark),
    };
    if (dto.status !== undefined) patch.status = dto.status;

    const updated = await this.db
      .update(contract)
      .set(patch)
      .where(eq(contract.id, id))
      .returning({ id: contract.id });
    const row = updated[0];
    if (!row) throw new NotFoundException('单据不存在');
    return row;
  }

  async updateContractStatus(
    id: string,
    dto: ArchiveStatusDto,
  ): Promise<ArchiveWriteResult> {
    const status = pickEnum(CONTRACT_STATUSES, dto.status === 'active' ? 'effective' : 'voided');
    if (!status) throw new BadRequestException('不支持的单据状态');
    const updated = await this.db
      .update(contract)
      .set({ status })
      .where(eq(contract.id, id))
      .returning({ id: contract.id });
    const row = updated[0];
    if (!row) throw new NotFoundException('单据不存在');
    return row;
  }

  // ==================== 设备台账 ====================
  async listDevices(query: ArchiveQueryDto): Promise<PageResponse<Device>> {
    const { page, pageSize, offset } = normalizePaging(query.page, query.pageSize);
    const conditions: SQL[] = [];
    if (query.keyword && query.keyword.trim() !== '') {
      const pattern = `%${query.keyword.trim()}%`;
      const keywordWhere = or(
        like(device.sn, pattern),
        like(device.name, pattern),
        like(device.model, pattern),
      );
      if (keywordWhere) conditions.push(keywordWhere);
    }
    if (query.status) conditions.push(eq(device.status, query.status));
    const where = conditions.length > 0 ? and(...conditions) : undefined;

    const [rows, totalRows] = await Promise.all([
      this.db
        .select({ row: device, projectName: serviceProject.name })
        .from(device)
        .leftJoin(serviceProject, eq(device.projectId, serviceProject.id))
        .where(where)
        .orderBy(desc(device.createdAt))
        .limit(pageSize)
        .offset(offset),
      this.db
        .select({ value: count() })
        .from(device)
        .leftJoin(serviceProject, eq(device.projectId, serviceProject.id))
        .where(where),
    ]);

    return {
      items: rows.map((item) => mapDeviceRow(item.row, item.projectName)),
      total: Number(totalRows[0]?.value ?? 0),
      page,
      pageSize,
    };
  }

  async createDevice(dto: SaveDeviceDto): Promise<ArchiveWriteResult> {
    const sn = dto.sn.trim();
    const duplicated = await this.db
      .select({ id: device.id })
      .from(device)
      .where(eq(device.sn, sn))
      .limit(1);
    if (duplicated.length > 0) throw new ConflictException('设备 SN 已存在');

    return this.insertWithNumberRetry(async () => {
      const created = await this.db
        .insert(device)
        .values({
          sn,
          name: dto.name.trim(),
          model: textOrNull(dto.model),
          projectId: dto.projectId ?? null,
          contractId: dto.contractId ?? null,
          status: dto.status ?? 'in_use',
          warrantyStart: dto.warrantyStart ?? null,
          warrantyEnd: dto.warrantyEnd ?? null,
          maintenanceEnd: dto.maintenanceEnd ?? null,
          installedAt: dto.installedAt ?? null,
          partsBom: textOrNull(dto.partsBom),
        })
        .returning({ id: device.id });
      const row = created[0];
      if (!row) throw new BadRequestException('设备创建失败');
      return row;
    }, '设备 SN 冲突，请刷新后重试');
  }

  async updateDevice(
    id: string,
    dto: SaveDeviceDto,
  ): Promise<ArchiveWriteResult> {
    const sn = dto.sn.trim();
    const duplicated = await this.db
      .select({ id: device.id })
      .from(device)
      .where(and(eq(device.sn, sn), ne(device.id, id)))
      .limit(1);
    if (duplicated.length > 0) throw new ConflictException('设备 SN 已存在');

    const patch: Partial<typeof device.$inferInsert> = {
      sn,
      name: dto.name.trim(),
      model: textOrNull(dto.model),
      projectId: dto.projectId ?? null,
      contractId: dto.contractId ?? null,
      warrantyStart: dto.warrantyStart ?? null,
      warrantyEnd: dto.warrantyEnd ?? null,
      maintenanceEnd: dto.maintenanceEnd ?? null,
      installedAt: dto.installedAt ?? null,
      partsBom: textOrNull(dto.partsBom),
    };
    if (dto.status !== undefined) patch.status = dto.status;

    const updated = await this.db
      .update(device)
      .set(patch)
      .where(eq(device.id, id))
      .returning({ id: device.id });
    const row = updated[0];
    if (!row) throw new NotFoundException('设备不存在');
    return row;
  }

  async updateDeviceStatus(
    id: string,
    dto: DeviceStatusDto,
  ): Promise<ArchiveWriteResult> {
    const updated = await this.db
      .update(device)
      .set({ status: dto.status })
      .where(eq(device.id, id))
      .returning({ id: device.id });
    const row = updated[0];
    if (!row) throw new NotFoundException('设备不存在');
    return row;
  }

  // ==================== 服务网格 ====================
  async listGrids(query: ArchiveQueryDto): Promise<PageResponse<Grid>> {
    const { page, pageSize, offset } = normalizePaging(query.page, query.pageSize);
    const conditions: SQL[] = [];
    if (query.keyword && query.keyword.trim() !== '') {
      const pattern = `%${query.keyword.trim()}%`;
      const keywordWhere = or(
        like(serviceGrid.gridNo, pattern),
        like(serviceGrid.name, pattern),
        like(serviceGrid.province, pattern),
        like(serviceGrid.city, pattern),
        like(serviceGrid.district, pattern),
      );
      if (keywordWhere) conditions.push(keywordWhere);
    }
    if (query.status) conditions.push(query.status === 'disabled' || query.status === 'inactive'
      ? inArray(serviceGrid.status, ['disabled', 'inactive'])
      : eq(serviceGrid.status, query.status));
    const where = conditions.length > 0 ? and(...conditions) : undefined;

    const [rows, totalRows] = await Promise.all([
      this.db
        .select({
          row: serviceGrid,
          staffName: gridStaffMember.name,
          backupStaffName: gridBackupStaffMember.name,
        })
        .from(serviceGrid)
        .leftJoin(gridStaffMember, eq(serviceGrid.staffId, gridStaffMember.id))
        .leftJoin(
          gridBackupStaffMember,
          eq(serviceGrid.backupStaffId, gridBackupStaffMember.id),
        )
        .where(where)
        .orderBy(
          asc(serviceGrid.province),
          asc(serviceGrid.city),
          asc(serviceGrid.district),
          asc(serviceGrid.name),
        )
        .limit(pageSize)
        .offset(offset),
      this.db.select({ value: count() }).from(serviceGrid).where(where),
    ]);

    return {
      items: rows.map((item) =>
        mapGridRow(item.row, item.staffName, item.backupStaffName),
      ),
      total: Number(totalRows[0]?.value ?? 0),
      page,
      pageSize,
    };
  }

  async listGridOptions(): Promise<Grid[]> {
    const rows = await this.db
      .select({
        row: serviceGrid,
        staffName: gridStaffMember.name,
        backupStaffName: gridBackupStaffMember.name,
      })
      .from(serviceGrid)
      .leftJoin(gridStaffMember, eq(serviceGrid.staffId, gridStaffMember.id))
      .leftJoin(
        gridBackupStaffMember,
        eq(serviceGrid.backupStaffId, gridBackupStaffMember.id),
      )
      .where(eq(serviceGrid.status, 'active'))
      .orderBy(
        asc(serviceGrid.province),
        asc(serviceGrid.city),
        asc(serviceGrid.district),
        asc(serviceGrid.name),
      );
    return rows.map((item) =>
      mapGridRow(item.row, item.staffName, item.backupStaffName),
    );
  }

  async createGrid(_dto: SaveGridDto): Promise<ArchiveWriteResult> {
    throw new ForbiddenException('服务网格由CRM统一维护，请从正式服务网格目录查看');
  }

  async updateGrid(_id: string, _dto: SaveGridDto): Promise<ArchiveWriteResult> {
    throw new ForbiddenException('服务网格由CRM统一维护，请从正式服务网格目录查看');
  }

  async updateGridStatus(_id: string, _dto: ArchiveStatusDto): Promise<ArchiveWriteResult> {
    throw new ForbiddenException('服务网格由CRM统一维护，请从正式服务网格目录查看');
  }

  // ==================== 人员档案 ====================
  async listStaffs(query: ArchiveQueryDto): Promise<PageResponse<Staff>> {
    const { page, pageSize, offset } = normalizePaging(query.page, query.pageSize);
    const conditions: SQL[] = [];
    if (query.keyword && query.keyword.trim() !== '') {
      const pattern = `%${query.keyword.trim()}%`;
      const keywordWhere = or(
        like(staff.staffNo, pattern),
        like(staff.name, pattern),
        like(staff.phone, pattern),
      );
      if (keywordWhere) conditions.push(keywordWhere);
    }
    if (query.status) conditions.push(query.status === 'disabled' || query.status === 'inactive'
      ? inArray(staff.status, ['disabled', 'inactive'])
      : eq(staff.status, query.status));
    const where = conditions.length > 0 ? and(...conditions) : undefined;

    const [rows, totalRows] = await Promise.all([
      this.db
        .select({ row: staff, providerName: serviceProvider.name })
        .from(staff)
        .leftJoin(serviceProvider, eq(staff.providerId, serviceProvider.id))
        .where(where)
        .orderBy(desc(staff.createdAt))
        .limit(pageSize)
        .offset(offset),
      this.db
        .select({ value: count() })
        .from(staff)
        .leftJoin(serviceProvider, eq(staff.providerId, serviceProvider.id))
        .where(where),
    ]);

    const gridNames = await this.loadGridNames(
      rows
        .map((item) => item.row.gridId)
        .filter((gridId): gridId is string => gridId !== null),
    );

    return {
      items: rows.map((item) =>
        mapStaffRow(
          item.row,
          item.providerName,
          item.row.gridId ? gridNames.get(item.row.gridId) ?? null : null,
        ),
      ),
      total: Number(totalRows[0]?.value ?? 0),
      page,
      pageSize,
    };
  }

  async listStaffOptions(): Promise<Staff[]> {
    const rows = await this.db
      .select({ row: staff, providerName: serviceProvider.name })
      .from(staff)
      .leftJoin(serviceProvider, eq(staff.providerId, serviceProvider.id))
      .where(eq(staff.status, 'active'))
      .orderBy(asc(staff.name));
    const gridNames = await this.loadGridNames(
      rows
        .map((item) => item.row.gridId)
        .filter((gridId): gridId is string => gridId !== null),
    );
    return rows.map((item) =>
      mapStaffRow(
        item.row,
        item.providerName,
        item.row.gridId ? gridNames.get(item.row.gridId) ?? null : null,
      ),
    );
  }

  async createStaff(dto: SaveStaffDto): Promise<ArchiveWriteResult> {
    return this.insertWithNumberRetry(async () => {
      const existing = await this.db
        .select({ no: staff.staffNo })
        .from(staff)
        .where(like(staff.staffNo, `STF-${formatYearMonth(new Date())}-%`));
      const staffNo = await this.nextNo(
        existing.map((row) => row.no),
        'STF',
      );
      const created = await this.db
        .insert(staff)
        .values({
          staffNo,
          name: dto.name.trim(),
          phone: dto.phone,
          staffType: dto.staffType,
          providerId: dto.providerId ?? null,
          department: textOrNull(dto.department),
          gridId: dto.gridId ?? null,
          skills: textOrNull(dto.skills),
          productCategories: textOrNull(dto.productCategories),
          serviceRegion: textOrNull(dto.serviceRegion),
          commonLocation: textOrNull(dto.commonLocation),
          score: dto.score !== undefined ? String(dto.score) : null,
          busyStatus: dto.busyStatus ?? null,
          status: dto.status ?? 'active',
        })
        .returning({ id: staff.id });
      const row = created[0];
      if (!row) throw new BadRequestException('人员创建失败');
      return row;
    }, '人员编号生成冲突，请刷新后重试');
  }

  private async requireLocalStaff(id: string) {
    const [record] = await this.db.select({
      staffNo: staff.staffNo,
      staffSource: staff.staffSource,
    }).from(staff)
      .where(eq(staff.id, id)).limit(1);
    if (!record) throw new NotFoundException('人员不存在');
    if (record.staffSource === 'construction_management')
      throw new ForbiddenException('该人员由施工管理系统维护，请到施工管理系统修改');
    if (record.staffNo.startsWith('BASE-'))
      throw new ForbiddenException('人员来自正式目录，请在正式人员档案中维护');
  }

  async updateStaff(
    id: string,
    dto: SaveStaffDto,
  ): Promise<ArchiveWriteResult> {
    await this.requireLocalStaff(id);
    const patch: Partial<typeof staff.$inferInsert> = {
      name: dto.name.trim(),
      phone: dto.phone,
      staffType: dto.staffType,
      providerId: dto.providerId ?? null,
      department: textOrNull(dto.department),
      gridId: dto.gridId ?? null,
      skills: textOrNull(dto.skills),
      productCategories: textOrNull(dto.productCategories),
      serviceRegion: textOrNull(dto.serviceRegion),
      commonLocation: textOrNull(dto.commonLocation),
      score: dto.score !== undefined ? String(dto.score) : null,
      busyStatus: dto.busyStatus ?? null,
    };
    if (dto.status !== undefined) patch.status = dto.status;

    const updated = await this.db
      .update(staff)
      .set(patch)
      .where(and(eq(staff.id, id), notLike(staff.staffNo, 'BASE-%')))
      .returning({ id: staff.id });
    const row = updated[0];
    if (!row) {
      await this.requireLocalStaff(id);
      throw new ConflictException('人员资料已更新，请刷新后重试');
    }
    return row;
  }

  async updateStaffStatus(
    id: string,
    dto: ArchiveStatusDto,
  ): Promise<ArchiveWriteResult> {
    await this.requireLocalStaff(id);
    const updated = await this.db
      .update(staff)
      .set({ status: dto.status })
      .where(and(eq(staff.id, id), notLike(staff.staffNo, 'BASE-%')))
      .returning({ id: staff.id });
    const row = updated[0];
    if (!row) {
      await this.requireLocalStaff(id);
      throw new ConflictException('人员资料已更新，请刷新后重试');
    }
    return row;
  }

  // ==================== 服务商 ====================
  async listProviders(query: ArchiveQueryDto): Promise<PageResponse<Provider>> {
    const { page, pageSize, offset } = normalizePaging(query.page, query.pageSize);
    const conditions: SQL[] = [];
    if (query.keyword && query.keyword.trim() !== '') {
      const pattern = `%${query.keyword.trim()}%`;
      const keywordWhere = or(
        like(serviceProvider.providerNo, pattern),
        like(serviceProvider.name, pattern),
      );
      if (keywordWhere) conditions.push(keywordWhere);
    }
    if (query.status) conditions.push(query.status === 'disabled' || query.status === 'inactive'
      ? inArray(serviceProvider.status, ['disabled', 'inactive'])
      : eq(serviceProvider.status, query.status));
    const where = conditions.length > 0 ? and(...conditions) : undefined;

    const [rows, totalRows] = await Promise.all([
      this.db
        .select()
        .from(serviceProvider)
        .where(where)
        .orderBy(desc(serviceProvider.createdAt))
        .limit(pageSize)
        .offset(offset),
      this.db.select({ value: count() }).from(serviceProvider).where(where),
    ]);

    const engineerCounts = await this.loadEngineerCounts(
      rows.map((row) => row.id),
    );

    return {
      items: rows.map((row) =>
        mapProviderRow(row, engineerCounts.get(row.id) ?? 0),
      ),
      total: Number(totalRows[0]?.value ?? 0),
      page,
      pageSize,
    };
  }

  async listProviderOptions(): Promise<Provider[]> {
    const rows = await this.db
      .select()
      .from(serviceProvider)
      .where(eq(serviceProvider.status, 'active'))
      .orderBy(asc(serviceProvider.name));
    const engineerCounts = await this.loadEngineerCounts(
      rows.map((row) => row.id),
    );
    return rows.map((row) =>
      mapProviderRow(row, engineerCounts.get(row.id) ?? 0),
    );
  }

  async createProvider(dto: SaveProviderDto): Promise<ArchiveWriteResult> {
    return this.insertWithNumberRetry(async () => {
      const existing = await this.db
        .select({ no: serviceProvider.providerNo })
        .from(serviceProvider)
        .where(like(serviceProvider.providerNo, `PRV-${formatYearMonth(new Date())}-%`));
      const providerNo = await this.nextNo(
        existing.map((row) => row.no),
        'PRV',
      );
      const created = await this.db
        .insert(serviceProvider)
        .values({
          providerNo,
          name: dto.name.trim(),
          providerType: dto.providerType,
          admissionStatus: dto.admissionStatus ?? 'pending',
          qualificationUrl: textOrNull(dto.qualificationUrl),
          constructionTypes: textOrNull(dto.constructionTypes),
          serviceRegion: textOrNull(dto.serviceRegion),
          gridIds: dto.gridIds ?? null,
          settlementAccount: textOrNull(dto.settlementAccount),
          invoiceInfo: textOrNull(dto.invoiceInfo),
          rating: dto.rating ?? null,
          status: dto.status ?? 'active',
        })
        .returning({ id: serviceProvider.id });
      const row = created[0];
      if (!row) throw new BadRequestException('服务商创建失败');
      return row;
    }, '服务商编号生成冲突，请刷新后重试');
  }

  private async requireLocalProvider(id: string) {
    const [record] = await this.db.select({ providerNo: serviceProvider.providerNo }).from(serviceProvider)
      .where(eq(serviceProvider.id, id)).limit(1);
    if (!record) throw new NotFoundException('服务商不存在');
    if (record.providerNo.startsWith('BASE-'))
      throw new ForbiddenException('服务商来自正式目录，请在正式服务商档案中维护');
  }

  async updateProvider(
    id: string,
    dto: SaveProviderDto,
  ): Promise<ArchiveWriteResult> {
    await this.requireLocalProvider(id);
    const patch: Partial<typeof serviceProvider.$inferInsert> = {
      name: dto.name.trim(),
      providerType: dto.providerType,
      admissionStatus: dto.admissionStatus ?? 'pending',
      qualificationUrl: textOrNull(dto.qualificationUrl),
      constructionTypes: textOrNull(dto.constructionTypes),
      serviceRegion: textOrNull(dto.serviceRegion),
      gridIds: dto.gridIds ?? null,
      settlementAccount: textOrNull(dto.settlementAccount),
      invoiceInfo: textOrNull(dto.invoiceInfo),
      rating: dto.rating ?? null,
    };
    if (dto.status !== undefined) patch.status = dto.status;

    const updated = await this.db
      .update(serviceProvider)
      .set(patch)
      .where(and(eq(serviceProvider.id, id), notLike(serviceProvider.providerNo, 'BASE-%')))
      .returning({ id: serviceProvider.id });
    const row = updated[0];
    if (!row) {
      await this.requireLocalProvider(id);
      throw new ConflictException('服务商资料已更新，请刷新后重试');
    }
    return row;
  }

  async updateProviderStatus(
    id: string,
    dto: ArchiveStatusDto,
  ): Promise<ArchiveWriteResult> {
    await this.requireLocalProvider(id);
    const updated = await this.db
      .update(serviceProvider)
      .set({ status: dto.status })
      .where(and(eq(serviceProvider.id, id), notLike(serviceProvider.providerNo, 'BASE-%')))
      .returning({ id: serviceProvider.id });
    const row = updated[0];
    if (!row) {
      await this.requireLocalProvider(id);
      throw new ConflictException('服务商资料已更新，请刷新后重试');
    }
    return row;
  }

  // ==================== 项目下拉（档案关联用） ====================
  async listProjectOptions(): Promise<Project[]> {
    const rows = await this.db
      .select({ row: serviceProject, customerName: customer.name })
      .from(serviceProject)
      .leftJoin(customer, eq(serviceProject.customerId, customer.id))
      .orderBy(desc(serviceProject.createdAt))
      .limit(200);
    return rows.map((item) => mapProjectRow(item.row, item.customerName));
  }

  private async loadGridNames(ids: string[]): Promise<Map<string, string>> {
    const uniqueIds = Array.from(new Set(ids));
    if (uniqueIds.length === 0) return new Map<string, string>();
    const rows = await this.db
      .select({ id: serviceGrid.id, name: serviceGrid.name })
      .from(serviceGrid)
      .where(inArray(serviceGrid.id, uniqueIds));
    return new Map(rows.map((row) => [row.id, row.name]));
  }

  private async loadEngineerCounts(
    providerIds: string[],
  ): Promise<Map<string, number>> {
    const uniqueIds = Array.from(new Set(providerIds));
    if (uniqueIds.length === 0) return new Map<string, number>();
    const rows = await this.db
      .select({ providerId: staff.providerId, value: count() })
      .from(staff)
      .where(inArray(staff.providerId, uniqueIds))
      .groupBy(staff.providerId);
    const map = new Map<string, number>();
    rows.forEach((row: { providerId: string | null; value: number }) => {
      if (row.providerId) map.set(row.providerId, Number(row.value));
    });
    return map;
  }
}
