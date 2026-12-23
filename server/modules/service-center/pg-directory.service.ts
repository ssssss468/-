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
import {
  and,
  asc,
  count,
  desc,
  eq,
  ilike,
  inArray,
  like,
  or,
  type SQL,
} from 'drizzle-orm';
import type {
  BusinessRecord,
  FieldValue,
  ListQuery,
  ListResult,
  SaveRecordRequest,
} from '@shared/api.interface';
import { STAFF_SOURCE_LABELS } from '@shared/delivery-source/api.interface';
import {
  dlyServiceGrid,
  dlyServiceProvider,
  dlyStaff,
} from '../../database/schema';

type StaffRow = typeof dlyStaff.$inferSelect;
type GridRow = typeof dlyServiceGrid.$inferSelect;

export interface StaffAccountContext {
  userId: string;
  name?: string;
}
export interface StaffLinkInfo {
  id: string;
  name: string;
  active: boolean;
  providerId: string | null;
  baseLinkId: string | null;
}

const RECORD_ID_PATTERN = /^rec[a-zA-Z0-9]+$/;
const baseStaffLinkId = (staffNo: string): string | null => {
  if (!staffNo.startsWith('BASE-')) return null;
  const recordId: string = staffNo.slice(5);
  return RECORD_ID_PATTERN.test(recordId) ? recordId : null;
};

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (value: string): boolean => UUID_PATTERN.test(value);

const stringValue = (value: unknown): string => {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number') return String(value);
  return '';
};

const stringList = (value: unknown): string[] => {
  if (Array.isArray(value))
    return value.filter((item: unknown): item is string => typeof item === 'string');
  return typeof value === 'string' && value ? [value] : [];
};

const likePattern = (term: string): string =>
  '%' + term.replace(/[\\%_]/g, '\\$&') + '%';

const parseOffset = (cursor?: string): number => {
  const parsed: number = Number(cursor ?? '0');
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 0;
};

const formatYearMonth = (now: Date): string =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
  })
    .format(now)
    .replace('-', '');

const nextBusinessNo = (
  base: string,
  numbers: string[],
  now: Date = new Date(),
): string => {
  const prefix = `${base}-${formatYearMonth(now)}-`;
  const maxSequence = numbers.reduce((max: number, no: string) => {
    if (!no.startsWith(prefix)) return max;
    const sequence = Number(no.slice(prefix.length));
    return Number.isFinite(sequence) && sequence > max ? sequence : max;
  }, 0);
  return `${prefix}${String(maxSequence + 1).padStart(3, '0')}`;
};

const isUniqueViolation = (error: unknown): boolean => {
  let current: unknown = error;
  for (let depth = 0; depth < 5 && current; depth += 1) {
    const candidate = current as { code?: unknown; cause?: unknown };
    if (candidate.code === '23505') return true;
    current = candidate.cause;
  }
  return false;
};

@Injectable()
export class PgDirectoryService {
  constructor(
    @Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase,
  ) {}

  async listStaff(query: ListQuery): Promise<ListResult> {
    const status: string = query.status ?? '';
    if (status === '休假') return { items: [], hasMore: false, total: 0 };
    const conditions: SQL[] = [];
    const search: string = (query.search ?? '').trim();
    if (search) conditions.push(ilike(dlyStaff.name, likePattern(search)));
    if (status === '在岗') conditions.push(eq(dlyStaff.status, 'active'));
    else if (status === '停用') conditions.push(eq(dlyStaff.status, 'disabled'));
    const providerRid: string = (query.providerId ?? '').trim();
    if (providerRid) {
      const providerId: string | undefined = await this.providerIdByLink(providerRid);
      if (!providerId) return { items: [], hasMore: false, total: 0 };
      conditions.push(eq(dlyStaff.providerId, providerId));
    }
    const where: SQL | undefined = conditions.length ? and(...conditions) : undefined;
    const pageSize: number = Math.min(Math.max(query.pageSize ?? 20, 1), 50);
    const offset: number = parseOffset(query.cursor);
    const [totalRow] = await this.db
      .select({ total: count() })
      .from(dlyStaff)
      .where(where);
    const rows: StaffRow[] = await this.db
      .select()
      .from(dlyStaff)
      .where(where)
      .orderBy(desc(dlyStaff.createdAt), asc(dlyStaff.id))
      .limit(pageSize + 1)
      .offset(offset);
    const hasMore: boolean = rows.length > pageSize;
    const items: BusinessRecord[] = await this.staffRecords(rows.slice(0, pageSize));
    return {
      items,
      total: Number(totalRow?.total ?? 0),
      hasMore,
      nextCursor: hasMore ? String(offset + pageSize) : undefined,
    };
  }

  async listGrids(query: ListQuery): Promise<ListResult> {
    const conditions: SQL[] = [];
    const search: string = (query.search ?? '').trim();
    if (search) {
      const pattern: string = likePattern(search);
      const searchCondition: SQL | undefined = or(
        ilike(dlyServiceGrid.name, pattern),
        ilike(dlyServiceGrid.province, pattern),
        ilike(dlyServiceGrid.city, pattern),
        ilike(dlyServiceGrid.district, pattern),
        ilike(dlyServiceGrid.town, pattern),
      );
      if (searchCondition) conditions.push(searchCondition);
    }
    conditions.push(
      eq(dlyServiceGrid.status, query.status === '停用' ? 'disabled' : 'active'),
    );
    const where: SQL | undefined = conditions.length ? and(...conditions) : undefined;
    if (query.all) {
      const rows: GridRow[] = await this.db
        .select()
        .from(dlyServiceGrid)
        .where(where)
        .orderBy(desc(dlyServiceGrid.createdAt), asc(dlyServiceGrid.id));
      const items: BusinessRecord[] = await this.gridRecords(rows);
      return { items, hasMore: false, total: items.length };
    }
    const pageSize: number = Math.min(Math.max(query.pageSize ?? 20, 1), 50);
    const offset: number = parseOffset(query.cursor);
    const [totalRow] = await this.db
      .select({ total: count() })
      .from(dlyServiceGrid)
      .where(where);
    const rows: GridRow[] = await this.db
      .select()
      .from(dlyServiceGrid)
      .where(where)
      .orderBy(desc(dlyServiceGrid.createdAt), asc(dlyServiceGrid.id))
      .limit(pageSize + 1)
      .offset(offset);
    const hasMore: boolean = rows.length > pageSize;
    const items: BusinessRecord[] = await this.gridRecords(rows.slice(0, pageSize));
    return {
      items,
      total: Number(totalRow?.total ?? 0),
      hasMore,
      nextCursor: hasMore ? String(offset + pageSize) : undefined,
    };
  }

  async getStaff(id: string): Promise<BusinessRecord> {
    const row: StaffRow | undefined = await this.findStaff(id);
    if (!row) throw new NotFoundException('档案不存在或无权访问');
    return (await this.staffRecords([row]))[0];
  }

  async resolveStaffLinks(linkIds: string[]): Promise<Map<string, StaffLinkInfo>> {
    const unique: string[] = [...new Set(linkIds.map((id: string) => id.trim()).filter(Boolean))];
    const result: Map<string, StaffLinkInfo> = new Map();
    if (!unique.length) return result;
    const uuids: string[] = unique.filter((id: string) => isUuid(id));
    const recordIds: string[] = unique.filter((id: string) => !isUuid(id) && RECORD_ID_PATTERN.test(id));
    const rows: StaffRow[] = [];
    if (uuids.length) {
      const uuidRows: StaffRow[] = await this.db
        .select()
        .from(dlyStaff)
        .where(inArray(dlyStaff.id, uuids));
      rows.push(...uuidRows);
    }
    if (recordIds.length) {
      const baseRows: StaffRow[] = await this.db
        .select()
        .from(dlyStaff)
        .where(inArray(dlyStaff.staffNo, recordIds.map((id: string) => 'BASE-' + id)));
      rows.push(...baseRows);
    }
    const byId: Map<string, StaffRow> = new Map(rows.map((row: StaffRow) => [row.id, row]));
    const byStaffNo: Map<string, StaffRow> = new Map(rows.map((row: StaffRow) => [row.staffNo, row]));
    for (const id of unique) {
      const row: StaffRow | undefined = isUuid(id) ? byId.get(id) : byStaffNo.get('BASE-' + id);
      if (!row) continue;
      result.set(id, {
        id: row.id,
        name: row.name,
        active: row.status === 'active',
        providerId: row.providerId,
        baseLinkId: baseStaffLinkId(row.staffNo),
      });
    }
    return result;
  }

  async getGrid(id: string): Promise<BusinessRecord> {
    const row: GridRow | undefined = await this.findGrid(id);
    if (!row) throw new NotFoundException('档案不存在或无权访问');
    return (await this.gridRecords([row]))[0];
  }

  async saveStaff(
    body: SaveRecordRequest,
    id?: string,
    account?: StaffAccountContext,
  ): Promise<BusinessRecord> {
    const values: Record<string, FieldValue> = body.values ?? {};
    const existing: StaffRow | undefined = id ? await this.findStaff(id) : undefined;
    if (id && !existing) throw new NotFoundException('档案不存在');
    if (existing?.staffSource === 'construction_management')
      throw new ForbiddenException('该人员由施工管理系统维护，请到施工管理系统修改');
    const creating: boolean = !existing;
    const name: string = '姓名' in values
      ? stringValue(values['姓名']) || stringValue(account?.name)
      : creating
        ? stringValue(account?.name)
        : existing?.name ?? '';
    if (!name) throw new BadRequestException('请填写姓名');
    const phone: string = '电话' in values
      ? stringValue(values['电话'])
      : creating
        ? ''
        : existing?.phone ?? '';
    const department: string | null = '所属部门' in values
      ? stringValue(values['所属部门']) || null
      : creating
        ? null
        : existing?.department ?? null;
    const staffTypeInput: string | undefined =
      '人员类型' in values ? stringValue(values['人员类型']) : undefined;
    const staffType: string = staffTypeInput === '内部'
      ? 'internal_engineer'
      : staffTypeInput === '外部'
        ? 'provider_engineer'
        : creating
          ? 'unknown'
          : existing?.staffType ?? 'unknown';
    const statusInput: string | undefined =
      '状态' in values ? stringValue(values['状态']) : undefined;
    const status: string = statusInput === undefined
      ? creating
        ? 'active'
        : existing?.status ?? 'active'
      : statusInput === '停用'
        ? 'disabled'
        : 'active';
    let providerId: string | null;
    if ('所属服务商' in values) {
      const providerLink: string[] = stringList(values['所属服务商']);
      const resolved: string | undefined = providerLink.length
        ? await this.providerIdByLink(providerLink[0])
        : undefined;
      providerId = resolved ?? null;
    } else {
      providerId = creating ? null : existing?.providerId ?? null;
    }
    if (account && !providerId)
      throw new BadRequestException('请选择所属服务商，方便转派时找到该人员。');
    const now: Date = new Date();
    try {
      if (!existing) {
        const staffNo: string = await this.nextStaffNo(now);
        const [inserted] = await this.db
          .insert(dlyStaff)
          .values({
            staffNo,
            name,
            phone,
            staffType,
            providerId,
            department,
            status,
            platformUserId: account ? account.userId : null,
            staffSource: 'internal',
          })
          .returning();
        return this.getStaff(inserted.id);
      }
      await this.db
        .update(dlyStaff)
        .set({
          name,
          phone,
          staffType,
          providerId,
          department,
          status,
          updatedAt: now,
        })
        .where(eq(dlyStaff.id, existing.id));
      return this.getStaff(existing.id);
    } catch (error: unknown) {
      if (isUniqueViolation(error))
        throw new ConflictException('服务人员编号或飞书账号已存在，请核对后重试。');
      throw error;
    }
  }

  async saveGrid(
    body: SaveRecordRequest,
    id?: string,
  ): Promise<BusinessRecord> {
    const values: Record<string, FieldValue> = body.values ?? {};
    const existing: GridRow | undefined = id ? await this.findGrid(id) : undefined;
    if (id && !existing) throw new NotFoundException('档案不存在');
    const creating: boolean = !existing;
    const name: string = '网格名称' in values
      ? stringValue(values['网格名称'])
      : existing?.name ?? '';
    if (!name) throw new BadRequestException('请填写网格名称');
    const province: string = '省' in values
      ? stringValue(values['省'])
      : existing?.province ?? '';
    const city: string = '市' in values
      ? stringValue(values['市'])
      : existing?.city ?? '';
    const district: string = '区／县' in values
      ? stringValue(values['区／县'])
      : existing?.district ?? '';
    const town: string = '所属镇街' in values
      ? stringValue(values['所属镇街'])
      : existing?.town ?? '';
    let staffId: string | null;
    if ('网格负责人' in values) {
      const staffLink: string[] = stringList(values['网格负责人']);
      staffId = staffLink.length ? await this.requireStaffId(staffLink[0]) : null;
    } else {
      staffId = existing?.staffId ?? null;
    }
    const statusInput: string | undefined =
      '状态' in values ? stringValue(values['状态']) : undefined;
    const status: string = statusInput === undefined
      ? creating
        ? 'active'
        : existing?.status ?? 'active'
      : statusInput === '停用'
        ? 'disabled'
        : 'active';
    const now: Date = new Date();
    try {
      if (!existing) {
        const gridNo: string = await this.nextGridNo(now);
        const [inserted] = await this.db
          .insert(dlyServiceGrid)
          .values({
            gridNo,
            name,
            province,
            city,
            district,
            town,
            staffId,
            status,
          })
          .returning();
        return this.getGrid(inserted.id);
      }
      await this.db
        .update(dlyServiceGrid)
        .set({
          name,
          province,
          city,
          district,
          town,
          staffId,
          status,
          updatedAt: now,
        })
        .where(eq(dlyServiceGrid.id, existing.id));
      return this.getGrid(existing.id);
    } catch (error: unknown) {
      if (isUniqueViolation(error))
        throw new ConflictException('服务网格编号已存在，请核对后重试。');
      throw error;
    }
  }

  private async nextStaffNo(now: Date): Promise<string> {
    const prefix: string = 'STF-' + formatYearMonth(now) + '-';
    const rows: { no: string }[] = await this.db
      .select({ no: dlyStaff.staffNo })
      .from(dlyStaff)
      .where(like(dlyStaff.staffNo, prefix + '%'));
    return nextBusinessNo('STF', rows.map((row: { no: string }) => row.no), now);
  }

  private async nextGridNo(now: Date): Promise<string> {
    const prefix: string = 'GRID-' + formatYearMonth(now) + '-';
    const rows: { no: string }[] = await this.db
      .select({ no: dlyServiceGrid.gridNo })
      .from(dlyServiceGrid)
      .where(like(dlyServiceGrid.gridNo, prefix + '%'));
    return nextBusinessNo('GRID', rows.map((row: { no: string }) => row.no), now);
  }

  private async findStaff(id: string): Promise<StaffRow | undefined> {
    if (!isUuid(id)) return undefined;
    const [row] = await this.db
      .select()
      .from(dlyStaff)
      .where(eq(dlyStaff.id, id))
      .limit(1);
    return row;
  }

  private async findGrid(id: string): Promise<GridRow | undefined> {
    if (!isUuid(id)) return undefined;
    const [row] = await this.db
      .select()
      .from(dlyServiceGrid)
      .where(eq(dlyServiceGrid.id, id))
      .limit(1);
    return row;
  }

  async providerIdByLink(value: string): Promise<string | undefined> {
    const trimmed: string = value.trim();
    if (!trimmed) return undefined;
    const condition: SQL = isUuid(trimmed)
      ? eq(dlyServiceProvider.id, trimmed)
      : eq(dlyServiceProvider.providerNo, 'BASE-' + trimmed);
    const [row] = await this.db
      .select({ id: dlyServiceProvider.id })
      .from(dlyServiceProvider)
      .where(condition)
      .limit(1);
    return row?.id;
  }

  private async requireStaffId(staffId: string): Promise<string> {
    if (!isUuid(staffId))
      throw new BadRequestException('网格负责人包含不存在的档案');
    const [row] = await this.db
      .select({ id: dlyStaff.id })
      .from(dlyStaff)
      .where(eq(dlyStaff.id, staffId))
      .limit(1);
    if (!row) throw new BadRequestException('网格负责人包含不存在的档案');
    return row.id;
  }

  private async staffRecords(rows: StaffRow[]): Promise<BusinessRecord[]> {
    const providerIds: string[] = [
      ...new Set(
        rows.flatMap((row: StaffRow) => (row.providerId ? [row.providerId] : [])),
      ),
    ];
    const providers: { id: string; name: string }[] = providerIds.length
      ? await this.db
          .select({ id: dlyServiceProvider.id, name: dlyServiceProvider.name })
          .from(dlyServiceProvider)
          .where(inArray(dlyServiceProvider.id, providerIds))
      : [];
    const names: Map<string, string> = new Map(
      providers.map((item: { id: string; name: string }) => [item.id, item.name]),
    );
    return rows.map((row: StaffRow) =>
      this.staffRecord(row, row.providerId ? names.get(row.providerId) ?? '' : ''),
    );
  }

  private staffRecord(row: StaffRow, providerName: string): BusinessRecord {
    const staffType: string = row.staffType === 'internal_engineer'
      ? '内部'
      : row.staffType === 'provider_engineer'
        ? '外部'
        : '';
    const providerId: string = row.providerId ?? '';
    return {
      id: row.id,
      name: row.name,
      values: {
        姓名: row.name,
        电话: row.phone,
        人员类型: staffType,
        所属服务商: providerId ? [providerId] : [],
        所属部门: row.department ?? '',
        来源:
          STAFF_SOURCE_LABELS[
            row.staffSource === 'construction_management'
              ? 'construction_management'
              : 'internal'
          ],
        状态: row.status === 'active' ? '在岗' : '停用',
        备注: '',
      },
      labels: { 所属服务商: providerName ? [providerName] : [] },
    };
  }

  private async gridRecords(rows: GridRow[]): Promise<BusinessRecord[]> {
    const staffIds: string[] = [
      ...new Set(
        rows.flatMap((row: GridRow) => (row.staffId ? [row.staffId] : [])),
      ),
    ];
    const people: { id: string; name: string }[] = staffIds.length
      ? await this.db
          .select({ id: dlyStaff.id, name: dlyStaff.name })
          .from(dlyStaff)
          .where(inArray(dlyStaff.id, staffIds))
      : [];
    const names: Map<string, string> = new Map(
      people.map((item: { id: string; name: string }) => [item.id, item.name]),
    );
    return rows.map((row: GridRow) => {
      const staffId: string = row.staffId ?? '';
      const staffName: string = staffId ? names.get(staffId) ?? '' : '';
      return {
        id: row.id,
        name: row.name,
        values: {
          网格名称: row.name,
          网格编号: row.gridNo,
          地域范围: [row.province, row.city, row.district, row.town]
            .filter(Boolean)
            .join(' '),
          省: row.province,
          市: row.city,
          '区／县': row.district,
          所属镇街: row.town,
          网格负责人: staffId ? [staffId] : [],
          状态: row.status === 'active' ? '有效' : '停用',
        },
        labels: { 网格负责人: staffName ? [staffName] : [] },
      };
    });
  }
}
