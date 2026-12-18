import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, NotFoundException, Optional, ServiceUnavailableException } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { DRIZZLE_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { randomUUID } from 'node:crypto';
import { BaseRepository, type BaseFilter } from '../service-center/base.repository';
import { effectiveStatus, ids, text, type BaseRow } from '../service-center/base-value';
import { demoMode, productionWork, type CustomerIdentity } from './work-order.model';

const adminField = '客户项目管理员';
const nameField = '客户提单联系人称呼';
const relationFields = ['所属项目', '联系人', '允许提单', '关系确认状态', '生效日期', '结束日期', adminField, nameField];
const matches = (field_name: string, value: string) => ({ field_name, operator: 'contains' as const, value: [value] });
const one = (field: unknown, id: string) => ids(field).length === 1 && ids(field)[0] === id;
const eligible = (customer: CustomerIdentity) => productionWork() && !demoMode() && !customer.projectScope;

function current(row: BaseRow) {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', dateStyle: 'short' }).format(new Date());
  return effectiveStatus(row.fields, true, today) === '当前有效';
}

function record(value: unknown) {
  if (typeof value !== 'string' || !/^rec[a-zA-Z0-9]+$/.test(value)) throw new BadRequestException('请选择有效的项目或联系人。');
  return value;
}

function contactName(value: unknown) {
  if (typeof value !== 'string' || !value.trim() || Array.from(value.trim()).length > 40)
    throw new BadRequestException('请填写 1 至 40 个字的联系人称呼。');
  return value.trim();
}

@Injectable()
export class CustomerProjectContacts {
  constructor(private readonly base: BaseRepository, @Optional() @Inject(DRIZZLE_DATABASE) private readonly db?: PostgresJsDatabase) {}

  private async relations(conditions: NonNullable<BaseFilter['conditions']>) {
    const rows: BaseRow[] = [];
    let cursor: string | undefined;
    do {
      const result = await this.base.search('contactRelations', relationFields, { conjunction: 'and', conditions }, cursor, 500);
      rows.push(...(result.items ?? []));
      const next = result.has_more ? result.page_token : undefined;
      if (result.has_more && (!next || next === cursor)) throw new ServiceUnavailableException('项目联系人资料暂不完整，请刷新后再试。');
      cursor = next;
    } while (cursor);
    return rows;
  }

  private isAdmin(row: BaseRow, customer: CustomerIdentity) {
    return row.fields[adminField] === true && one(row.fields['联系人'], customer.id) && current(row);
  }

  async projects(customer: CustomerIdentity) {
    if (!eligible(customer)) return [];
    const relations = await this.relations([matches('联系人', customer.id)]);
    const projectIds = [...new Set(relations.filter((row) => this.isAdmin(row, customer)).map((row) => ids(row.fields['所属项目'])[0]))];
    if (!projectIds.length) return [];
    return (await this.base.batchGet('projects', projectIds))
      .filter((row) => row.fields['演示数据'] !== true)
      .map((row) => ({ id: row.record_id, name: text(row.fields['项目名称']), address: text(row.fields['详细地址']) }));
  }

  private async authorize(customer: CustomerIdentity, projectId: string) {
    if (!eligible(customer)) throw new ForbiddenException('没有此项目的联系人管理权限。');
    const [project, relations] = await Promise.all([
      this.base.get('projects', projectId),
      this.relations([matches('所属项目', projectId), matches('联系人', customer.id)]),
    ]);
    if (project?.record_id !== projectId || project.fields['演示数据'] === true ||
        !relations.some((row) => one(row.fields['所属项目'], projectId) && this.isAdmin(row, customer)))
      throw new ForbiddenException('没有此项目的联系人管理权限。');
    return project;
  }

  async contacts(customer: CustomerIdentity, project: unknown) {
    const projectId = record(project);
    await this.authorize(customer, projectId);
    const relations = (await this.relations([matches('所属项目', projectId)])).filter((row) =>
      one(row.fields['所属项目'], projectId) && current(row) &&
      (row.fields['允许提单'] === true || Boolean(text(row.fields[nameField]))) && row.fields[adminField] !== true);
    const contacts = await this.base.batchGet('contacts', [...new Set(relations.map((row) => ids(row.fields['联系人'])[0]))]);
    const byId = new Map(contacts.map((row) => [row.record_id, row]));
    return relations.flatMap((row) => {
      const person = byId.get(ids(row.fields['联系人'])[0]);
      const phone = text(person?.fields['电话']).trim();
      if (!/^1[3-9]\d{9}$/.test(phone) || text(person?.fields['状态']) !== '有效' || person?.fields['演示数据'] === true) return [];
      return [{ id: row.record_id, name: text(row.fields[nameField]) || text(person?.fields['姓名']),
        maskedPhone: phone.slice(0, 3) + '****' + phone.slice(-4), enabled: row.fields['允许提单'] === true }];
    });
  }

  private async change<T>(projectId: string, phone: string | undefined, operation: () => Promise<T>) {
    if (!this.db) throw new ServiceUnavailableException('联系人管理暂不可用。');
    return this.db.transaction(async (tx) => {
      const keys = ['customer-contacts:project:' + projectId];
      if (phone) keys.push('customer-contacts:phone:' + phone);
      for (const key of keys) {
        const [result] = await tx.execute(sql`select pg_try_advisory_xact_lock(hashtextextended(${key}, 0)) as acquired`);
        if (result?.acquired !== true) throw new ConflictException('联系人正在更新，请稍后重试。');
      }
      return operation();
    });
  }

  async add(customer: CustomerIdentity, project: unknown, inputName: unknown, inputPhone: unknown) {
    const projectId = record(project);
    const name = contactName(inputName);
    if (typeof inputPhone !== 'string' || !/^1[3-9]\d{9}$/.test(inputPhone.trim()))
      throw new BadRequestException('请输入有效的 11 位手机号。');
    const phone = inputPhone.trim();
    return this.change(projectId, phone, async () => {
      const project = await this.authorize(customer, projectId);
      const result = await this.base.search('contacts', ['姓名', '电话', '状态', '演示数据'],
        { conjunction: 'and', conditions: [{ field_name: '电话', operator: 'is', value: [phone] }] }, undefined, 2);
      const found = result.items ?? [];
      const existing = found[0];
      if (result.has_more || found.length > 1 || (existing &&
          (text(existing.fields['电话']).trim() !== phone || text(existing.fields['状态']) !== '有效' || existing.fields['演示数据'] === true)))
        throw new ConflictException('该手机号的联系人档案需后台核对。');

      const requestId = randomUUID();
      const person = existing ?? await this.base.write('contacts',
        { 姓名: name, 电话: phone, 状态: '有效', 演示数据: false }, undefined, requestId);
      const relations = await this.relations([matches('所属项目', projectId), matches('联系人', person.record_id)]);
      if (relations.length) {
        if (relations.length === 1 && one(relations[0].fields['所属项目'], projectId) && one(relations[0].fields['联系人'], person.record_id) &&
            current(relations[0]) && relations[0].fields['允许提单'] === true && relations[0].fields[nameField] === name &&
            relations[0].fields[adminField] !== true) return { id: relations[0].record_id };
        throw new ConflictException('该联系人已关联本项目，请在列表管理，或联系艾服务后台核对。');
      }
      const relation = await this.base.write('contactRelations', {
        所属项目: [projectId], 联系人: [person.record_id], 允许提单: true, 关系确认状态: '有效',
        关系名称: name + ' · ' + text(project.fields['项目名称']), [nameField]: name, 演示数据: false,
      }, undefined, requestId);
      return { id: relation.record_id };
    });
  }

  async update(customer: CustomerIdentity, project: unknown, relation: unknown, inputName: unknown, enabled: unknown) {
    const projectId = record(project);
    const relationId = record(relation);
    const name = contactName(inputName);
    if (typeof enabled !== 'boolean') throw new BadRequestException('请选择是否允许提单。');
    return this.change(projectId, undefined, async () => {
      await this.authorize(customer, projectId);
      const row = await this.base.get('contactRelations', relationId);
      if (!row || !one(row.fields['所属项目'], projectId) || !current(row) || row.fields[adminField] === true ||
          !(row.fields['允许提单'] === true || text(row.fields[nameField])))
        throw new NotFoundException('没有可管理的项目联系人。');
      const person = await this.base.get('contacts', ids(row.fields['联系人'])[0]);
      if (!person || text(person.fields['状态']) !== '有效' || person.fields['演示数据'] === true ||
          !/^1[3-9]\d{9}$/.test(text(person.fields['电话']).trim())) throw new ConflictException('联系人档案需后台核对。');
      await this.base.write('contactRelations', { [nameField]: name, 允许提单: enabled }, relationId);
      return { id: relationId };
    });
  }
}
