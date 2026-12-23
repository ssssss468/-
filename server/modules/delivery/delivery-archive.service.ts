import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import type { Client } from '@larksuiteoapi/node-sdk';
import type { ArchivePickerItem } from '@shared/delivery-source/archive-options';
import { callLarkJson } from '../../common/lark-openapi';
import { BaseRepository, type BaseFilter } from '../service-center/base.repository';
import { BASE_TOKEN, TABLES } from '../service-center/service-center.config';
import { ids, text, type BaseRow } from '../service-center/base-value';
import { TtlCache } from '../../common/ttl-cache';

interface LarkCreateResult {
  code?: number;
  data?: { records?: BaseRow[] };
}

@Injectable()
export class DeliveryArchiveService {
  private readonly listCache = new TtlCache<ArchivePickerItem[]>(60_000, 200);
  constructor(private readonly base: BaseRepository) {}

  private keyword(search?: string): string {
    return (search ?? '').trim().slice(0, 60);
  }

  private requiredText(value: unknown, label: string, max: number): string {
    if (typeof value !== 'string') throw new BadRequestException('请填写' + label);
    const trimmed = value.trim();
    if (!trimmed) throw new BadRequestException('请填写' + label);
    if (trimmed.length > max) throw new BadRequestException(label + '不能超过' + max + '个字');
    return trimmed;
  }

  private optionalText(value: unknown, label: string, max: number): string {
    if (value === undefined || value === null || String(value).trim() === '') return '';
    return this.requiredText(value, label, max);
  }

  private isCurrent(row: BaseRow): boolean {
    if (!row.record_id || row.fields['演示数据'] === true) return false;
    return text(row.fields['状态']) !== '停用';
  }

  async parties(search?: string): Promise<ArchivePickerItem[]> {
    const keyword = this.keyword(search);
    return this.listCache.get('parties:' + keyword, () => this.loadParties(keyword));
  }

  private async loadParties(keyword: string): Promise<ArchivePickerItem[]> {
    const conditions: NonNullable<NonNullable<BaseFilter>['conditions']> = [
      { field_name: '演示数据', operator: 'is', value: ['false'] },
    ];
    if (keyword) {
      conditions.push({ field_name: '主体名称', operator: 'contains', value: [keyword] });
    }
    const filter: BaseFilter = { conjunction: 'and', conditions };
    const page = await this.base.search('parties', ['主体名称', '地址', '状态', '演示数据'], filter, undefined, 30);
    return (page.items ?? [])
      .filter((row: BaseRow) => this.isCurrent(row))
      .map((row: BaseRow): ArchivePickerItem => {
        const address = text(row.fields['地址']);
        return {
          id: row.record_id ?? '',
          name: text(row.fields['主体名称']),
          ...(address ? { address } : {}),
        };
      });
  }

  async contacts(search?: string): Promise<ArchivePickerItem[]> {
    const keyword = this.keyword(search);
    return this.listCache.get('contacts:' + keyword, () => this.loadContacts(keyword));
  }

  private async loadContacts(keyword: string): Promise<ArchivePickerItem[]> {
    const filter: BaseFilter = {
      conjunction: 'and',
      conditions: [
        { field_name: '演示数据', operator: 'is', value: ['false'] },
      ],
    };
    if (keyword) {
      (filter.children ??= []).push({
        conjunction: 'or',
        conditions: [
          { field_name: '姓名', operator: 'contains', value: [keyword] },
          { field_name: '电话', operator: 'contains', value: [keyword] },
        ],
      });
    }
    const page = await this.base.search('contacts', ['姓名', '电话', '所属单位', '项目联系关系', '状态', '演示数据'], filter, undefined, 30);
    const rows = (page.items ?? []).filter((row: BaseRow) => this.isCurrent(row));
    const relationIds = [...new Set(rows.flatMap((row: BaseRow) => ids(row.fields['项目联系关系'])))];
    const relationParty = new Map<string, string>();
    if (relationIds.length) {
      const relations = await this.base.batchGet('contactRelations', relationIds);
      for (const relation of relations) {
        if (!relation.record_id || relation.fields['演示数据'] === true) continue;
        if (text(relation.fields['关系确认状态']) === '停用') continue;
        const partyId = ids(relation.fields['对接运营／使用方'])[0];
        if (partyId) relationParty.set(relation.record_id, partyId);
      }
    }
    const contactParty = new Map<string, string>();
    for (const row of rows) {
      const direct = ids(row.fields['所属单位'])[0];
      if (direct) {
        contactParty.set(row.record_id ?? '', direct);
        continue;
      }
      const candidates = [...new Set(ids(row.fields['项目联系关系'])
        .map(id => relationParty.get(id))
        .filter((id): id is string => Boolean(id)))];
      if (candidates.length === 1) contactParty.set(row.record_id ?? '', candidates[0]);
    }
    const parties = new Map((await this.base.batchGet('parties', [...contactParty.values()])).map((row: BaseRow) => [
      row.record_id ?? '',
      text(row.fields['主体名称']),
    ]));
    return rows.map((row: BaseRow): ArchivePickerItem => {
      const partyId = contactParty.get(row.record_id ?? '');
      return {
        id: row.record_id ?? '',
        name: text(row.fields['姓名']),
        phone: text(row.fields['电话']),
        ...(partyId ? { partyId } : {}),
        ...(partyId && parties.get(partyId) ? { organization: parties.get(partyId) } : {}),
      };
    });
  }

  private async findParty(name: string): Promise<ArchivePickerItem | undefined> {
    const page = await this.base.search('parties', ['主体名称', '地址', '演示数据'], {
      conjunction: 'and',
      conditions: [
        { field_name: '演示数据', operator: 'is', value: ['false'] },
        { field_name: '主体名称', operator: 'is', value: [name] },
      ],
    }, undefined, 5);
    const row = (page.items ?? []).find((item: BaseRow) =>
      item.record_id && item.fields['演示数据'] !== true && text(item.fields['主体名称']) === name);
    if (!row?.record_id) return undefined;
    const address = text(row.fields['地址']);
    return { id: row.record_id, name, ...(address ? { address } : {}) };
  }

  private async findContact(name: string, phone: string): Promise<ArchivePickerItem | undefined> {
    const page = await this.base.search('contacts', ['姓名', '电话', '所属单位', '演示数据'], {
      conjunction: 'and',
      conditions: [
        { field_name: '演示数据', operator: 'is', value: ['false'] },
        { field_name: '姓名', operator: 'is', value: [name] },
      ],
    }, undefined, 10);
    const row = (page.items ?? []).find((item: BaseRow) =>
      item.record_id && item.fields['演示数据'] !== true &&
      text(item.fields['姓名']) === name && text(item.fields['电话']) === phone);
    if (!row?.record_id) return undefined;
    const partyId = ids(row.fields['所属单位'])[0];
    const party = partyId ? await this.base.get('parties', partyId) : undefined;
    return {
      id: row.record_id,
      name,
      phone,
      ...(partyId ? { partyId } : {}),
      ...(party ? { organization: text(party.fields['主体名称']) } : {}),
    };
  }

  private async insertRecord(
    kind: 'parties' | 'contacts',
    fields: Record<string, unknown>,
    seed: string,
  ): Promise<BaseRow> {
    if (!this.base.configured()) throw new ServiceUnavailableException('档案数据访问尚未连接，请联系管理员');
    const table = kind === 'parties' ? TABLES.parties : TABLES.contacts;
    const digest = createHash('sha256').update('delivery-archive:' + kind + ':' + seed).digest('hex');
    const clientToken = `${digest.slice(0, 8)}-${digest.slice(8, 12)}-4${digest.slice(13, 16)}-a${digest.slice(17, 20)}-${digest.slice(20, 32)}`;
    const result: LarkCreateResult = await callLarkJson(
      { operation: 'bitable.appTableRecord.batchCreate' },
      (client: Client) => client.request<LarkCreateResult>({
        url: `/open-apis/bitable/v1/apps/${BASE_TOKEN}/tables/${table}/records/batch_create`,
        method: 'POST',
        params: { client_token: clientToken },
        data: { records: [{ fields }] },
      }),
    );
    const row = result.data?.records?.[0];
    if (!row?.record_id) throw new BadGatewayException('新增档案结果待核实，请稍后重试');
    await this.base.reads.invalidateArchives();
    return row;
  }

  async createParty(body: unknown): Promise<ArchivePickerItem> {
    const input = (body ?? {}) as {
      name?: unknown;
      creditCode?: unknown;
      address?: unknown;
      status?: unknown;
      note?: unknown;
    };
    const name = this.requiredText(input.name, '运营/使用方名称', 100);
    const creditCode = this.optionalText(input.creditCode, '统一社会信用代码', 100);
    const address = this.optionalText(input.address, '地址', 500);
    const status = input.status === undefined ? '有效' : this.requiredText(input.status, '状态', 10);
    if (!['有效', '停用'].includes(status)) {
      throw new BadRequestException('状态只能是有效或停用');
    }
    const note = this.optionalText(input.note, '备注', 8000);
    const existing = await this.findParty(name);
    if (existing) return existing;
    const row = await this.insertRecord('parties', {
      主体名称: name,
      '统一社会信用代码': creditCode,
      地址: address,
      状态: status,
      备注: note,
      演示数据: false,
    }, name);
    return { id: row.record_id ?? '', name, ...(address ? { address } : {}) };
  }

  async createContact(body: unknown): Promise<ArchivePickerItem> {
    const input = (body ?? {}) as { name?: unknown; phone?: unknown; partyId?: unknown };
    const name = this.requiredText(input.name, '联系人姓名', 50);
    const phone = this.requiredText(input.phone, '联系电话', 40);
    const partyId = input.partyId === undefined || input.partyId === ''
      ? ''
      : this.requiredText(input.partyId, '运营/使用方', 100);
    const existing = await this.findContact(name, phone);
    if (existing) return existing;
    const party = partyId ? await this.base.get('parties', partyId) : undefined;
    if (partyId && (!party || party.fields['演示数据'] === true || text(party.fields['状态']) === '停用'))
      throw new BadRequestException('请选择有效的运营/使用方');
    const row = await this.insertRecord('contacts', {
      姓名: name,
      电话: phone,
      ...(partyId ? { 所属单位: [partyId] } : {}),
      状态: '有效',
      演示数据: false,
    }, name + ':' + phone);
    return {
      id: row.record_id ?? '',
      name,
      phone,
      ...(partyId ? { partyId } : {}),
      ...(party ? { organization: text(party.fields['主体名称']) } : {}),
    };
  }
}
