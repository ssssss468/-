import {
  BadRequestException,
  Inject,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { DRIZZLE_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { eq, inArray } from 'drizzle-orm';
import { createHash } from 'node:crypto';
import { TtlCache } from '../../common/ttl-cache';
import { DeliveryBaseReader } from './base-reader.service';
import { text, type BaseRow } from '../service-center/base-value';
import { serviceProvider, staff } from './legacy/database/schema';

export type ProviderContactCandidate = {
  id: string;
  name: string;
  providerId: string;
  sourceStaffId: string;
  sourceRecordId: string;
  providerKey: string;
  providerName: string;
  userId?: string;
  phone?: string;
  internalStaffId?: string;
  unavailableReason?: string;
};

/** 与 directory.service 同算法：底表 record_id → 稳定 uuid（providers/staff 两类）。 */
const uuidKind = (kind: string, id: string) => {
  const h = createHash('sha256').update('delivery:' + kind + ':' + id).digest('hex');
  return h.slice(0, 8) + '-' + h.slice(8, 12) + '-4' + h.slice(13, 16) + '-8' + h.slice(17, 20) + '-' + h.slice(20, 32);
};

@Injectable()
export class ProviderContactDirectoryService {
  private readonly directoryRowsCache = new TtlCache<BaseRow[]>(10_000, 8);
  constructor(
    @Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase,
    private readonly base: DeliveryBaseReader,
  ) {}

  private async providerDirectoryRows(key: 'providerArchive' | 'providerContacts' | 'staff', fields: string[]) {
    const rows: BaseRow[] = [];
    let cursor: string | undefined;
    const cursors = new Set<string>();
    do {
      const page = await this.base.search(key, fields, undefined, cursor, 500);
      if (!Array.isArray(page.items))
        throw new ServiceUnavailableException('服务商资料返回格式异常，请重试');
      rows.push(...page.items);
      if (!page.has_more) return rows;
      if (!page.page_token || cursors.has(page.page_token))
        throw new ServiceUnavailableException('服务商资料分页异常，请重试');
      cursors.add(page.page_token);
      cursor = page.page_token;
    } while (cursor);
    return rows;
  }

  private providerDirectoryRowsCached(key: 'providerArchive' | 'providerContacts' | 'staff', fields: string[]) {
    return this.directoryRowsCache.get(`${key}:${fields.join(',')}`, () =>
      this.providerDirectoryRows(key, fields));
  }

  async approvedProviderArchive() {
    const rows = await this.providerDirectoryRowsCached('providerArchive', ['服务商名称', '服务商ID', '准入状态']);
    const providers: { key: string; id: string; name: string }[] = [];
    const seen = new Set<string>();
    for (const row of rows) {
      const key = text(row.fields['服务商ID']).trim() || row.record_id || '';
      if (!key) continue;
      if (seen.has(key))
        throw new ServiceUnavailableException('服务商标识重复，请先核实服务商档案');
      seen.add(key);
      const name = text(row.fields['服务商名称']).trim();
      const admit = text(row.fields['准入状态']).trim();
      if (!name || admit !== '通过') continue;
      providers.push({ key, id: uuidKind('providers', key), name });
    }
    return providers;
  }

  async warmOptions(): Promise<void> {
    await Promise.allSettled([this.approvedProviderArchive(), this.eligibleExternalStaff()]);
  }

  async eligibleExternalStaff(providerId?: string) {
    const [providers, contacts] = await Promise.all([
      this.approvedProviderArchive(),
      this.providerDirectoryRowsCached('providerContacts', ['姓名', '服务商ID', '角色状态', '飞书用户ID', '手机号']),
    ]);
    const selected = providerId ? providers.find(provider => provider.id === providerId || provider.key === providerId) : null;
    if (providerId && !selected)
      throw new BadRequestException('所选服务商未通过准入或已移除，请重新选择');
    const byKey = new Map(providers.map(provider => [provider.key, provider]));
    const userIds = [...new Set(contacts
      .map(row => text(row.fields['飞书用户ID']).trim())
      .filter(Boolean))];
    const boundRows = userIds.length
      ? await this.db.select({
          id: staff.id, name: staff.name, status: staff.status,
          platformUserId: staff.platformUserId, staffSource: staff.staffSource,
        }).from(staff).where(inArray(staff.platformUserId, userIds))
      : [];
    const boundByUser = new Map(boundRows.map(row => [row.platformUserId ?? '', row]));
    const seen = new Set<string>();
    const people: ProviderContactCandidate[] = [];
    for (const row of contacts) {
      const recordId = row.record_id || '';
      if (!recordId) continue;
      if (seen.has(recordId))
        throw new ServiceUnavailableException('服务商联系人资料重复，请核实后重试');
      seen.add(recordId);
      const provider = byKey.get(text(row.fields['服务商ID']).trim());
      const name = text(row.fields['姓名']).trim();
      if (!provider || !name || text(row.fields['角色状态']).trim() !== '启用') continue;
      const sourceStaffId = uuidKind('staff', recordId);
      const userId = text(row.fields['飞书用户ID']).trim();
      const boundProfile = userId ? boundByUser.get(userId) : undefined;
      const internalProfile = boundProfile?.staffSource === 'internal' ? boundProfile : undefined;
      people.push({
        id: boundProfile ? boundProfile.id : sourceStaffId,
        name: internalProfile ? internalProfile.name : name,
        providerId: provider.id, sourceStaffId, sourceRecordId: recordId,
        providerKey: provider.key, providerName: provider.name,
        ...(text(row.fields['手机号']).trim() ? { phone: text(row.fields['手机号']).trim() } : {}),
        ...(userId ? { userId } : {}),
        ...(internalProfile ? {
          internalStaffId: internalProfile.id,
          ...(internalProfile.status !== 'active' ? { unavailableReason: '内部人员档案已停用' } : {}),
        } : {}),
      });
    }
    return people.filter(person => !selected || person.providerId === selected.id)
      .sort((left, right) => left.name.localeCompare(right.name, 'zh-Hans-CN'));
  }

  async resolveExternalStaff(id: string, candidates?: ProviderContactCandidate[], providerId?: string) {
    const matches = (candidates ?? await this.eligibleExternalStaff())
      .filter(person => (person.id === id || person.sourceStaffId === id) &&
        (!providerId || person.providerId === providerId));
    if (matches.length !== 1)
      throw new BadRequestException(matches.length ? '所选人员对应多个服务商联系人，请核实后重新选择' : '所选人员不属于已准入服务商的启用联系人，请重新选择');
    return matches[0];
  }

  async materializeExternalStaff(person: ProviderContactCandidate, database: PostgresJsDatabase = this.db) {
    if (person.internalStaffId) {
      const [record] = await database.select().from(staff)
        .where(eq(staff.id, person.internalStaffId)).limit(1);
      if (!record || record.status !== 'active')
        throw new BadRequestException('该人员内部人员档案已停用，请核对后重试');
      return record;
    }
    await database.insert(serviceProvider).values({
      id: person.providerId, providerNo: 'BASE-' + person.providerKey,
      name: person.providerName, providerType: 'external',
    }).onConflictDoUpdate({
      target: serviceProvider.id,
      set: { name: person.providerName, updatedAt: new Date() },
    });
    let existing: typeof staff.$inferSelect | undefined;
    if (person.userId) {
      const [bound] = await database.select().from(staff)
        .where(eq(staff.platformUserId, person.userId)).limit(1);
      if (bound?.staffSource === 'internal') {
        if (bound.status !== 'active')
          throw new BadRequestException('该人员内部人员档案已停用，请核对后重试');
        return bound;
      }
      existing = bound;
    }
    if (!existing) {
      const [byId] = await database.select().from(staff)
        .where(eq(staff.id, person.id)).limit(1);
      existing = byId;
    }
    if (!existing) {
      const [byNo] = await database.select().from(staff)
        .where(eq(staff.staffNo, 'BASE-' + person.sourceRecordId)).limit(1);
      existing = byNo;
    }
    const now = new Date();
    const phone = person.phone || existing?.phone || '-';
    if (existing) {
      await database.update(staff).set({
        name: person.name, phone, staffType: 'provider_engineer',
        providerId: person.providerId, status: 'active',
        platformUserId: person.userId ?? null, staffSource: 'construction_management',
        updatedAt: now,
      }).where(eq(staff.id, existing.id));
    } else {
      await database.insert(staff).values({
        id: person.id, staffNo: 'BASE-' + person.sourceRecordId,
        name: person.name, phone, staffType: 'provider_engineer',
        providerId: person.providerId, status: 'active',
        platformUserId: person.userId ?? null, staffSource: 'construction_management',
      });
    }
    const [record] = await database.select().from(staff)
      .where(eq(staff.id, existing?.id ?? person.id));
    if (!record || record.status !== 'active' || (person.userId && record.platformUserId !== person.userId))
      throw new BadRequestException('执行人员账号同步结果不一致，请刷新后重试');
    return record;
  }
}
