import { BadRequestException, ConflictException, Inject, Injectable } from '@nestjs/common';
import { DRIZZLE_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { sql } from 'drizzle-orm';
import {
  changeSubsystemProjectSchema, normalizeSubsystemCounts, subsystemDisplayName, updateSubsystemSchema, type SubsystemMutationResult,
} from '@shared/subsystem-management';
import type { BusinessRecord } from '@shared/api.interface';
import { BaseRepository } from './base.repository';
import { dateTime, ids, numberField, projectRow, text, type BaseRow } from './base-value';
import { SUBSYSTEM_FIELDS } from './project-resource-values';
import { projectAddressInfo } from './subsystem-project';
import { ticket, licenseApply } from '../delivery/legacy/database/schema';

@Injectable()
export class SubsystemManageService {
  constructor(
    private readonly base: BaseRepository,
    @Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase,
  ) {}
  private async requireProject(projectId: string): Promise<BaseRow> {
    const project = await this.base.get('projects', projectId);
    if (!project || project.record_id !== projectId || project.fields['演示数据'] === true)
      throw new BadRequestException('请选择存在的正式项目');
    return project;
  }
  private async record(row: BaseRow): Promise<BusinessRecord> {
    const record = projectRow(row, {
      nameField: '子系统名称',
      fields: [...SUBSYSTEM_FIELDS, { key: '所属项目', label: '所属项目', type: 'link', target: 'projects', multiple: true }],
    });
    const name = text(row.fields['子系统名称']).trim() || text(row.fields['业务系统名称']).trim() ||
      text(row.fields['子系统编号']).trim();
    record.name = name;
    record.values['子系统名称'] = name;
    record.values['经度'] = numberField(row.fields['经度']);
    record.values['纬度'] = numberField(row.fields['纬度']);
    record.values['车位数'] = numberField(row.fields['车位数']);
    record.values['创建时间'] = dateTime(row.fields['创建时间']);
    record.values['创建人'] = text(row.fields['创建人']).trim();
    const projectIds = ids(row.fields['所属项目']);
    const projects = await this.base.batchGet('projects', projectIds);
    record.labels['所属项目'] = projectIds.map(
      (id: string) => text(projects.find(project => project.record_id === id)?.fields['项目名称']) || '项目名称待补充',
    );
    return record;
  }
  async update(id: string, input: unknown): Promise<SubsystemMutationResult> {
    const parsed = updateSubsystemSchema.safeParse(input);
    if (!parsed.success) throw new BadRequestException(parsed.error.issues.map(issue => issue.message).join('；'));
    const body = parsed.data;
    await this.requireProject(body.projectId);
    const counts = normalizeSubsystemCounts(body.softwareSystem, body);
    const row = await this.base.updateOfficialSubsystem(id, {
      子系统名称: body.name, 服务地址: body.address, 经度: body.longitude, 纬度: body.latitude,
      通道数: counts.channelCount, 车位数: counts.parkingSpaceCount,
      软件系统: body.softwareSystem, 软件类型: body.softwareType, 所属项目: [body.projectId],
    });
    return { record: await this.record(row) };
  }
  async changeProject(id: string, input: unknown): Promise<SubsystemMutationResult> {
    const parsed = changeSubsystemProjectSchema.safeParse(input);
    if (!parsed.success) throw new BadRequestException(parsed.error.issues.map(issue => issue.message).join('；'));
    const project = await this.requireProject(parsed.data.projectId);
    const before = await this.base.get('subsystems', id);
    if (!before || before.record_id !== id || before.fields['演示数据'] === true)
      throw new BadRequestException('正式子系统不存在或不可变更');
    const info = projectAddressInfo(project);
    const hasCoords = parsed.data.longitude !== undefined && parsed.data.latitude !== undefined;
    const address = parsed.data.address ?? info.address;
    const longitude = hasCoords ? parsed.data.longitude : info.longitude;
    const latitude = hasCoords ? parsed.data.latitude : info.latitude;
    const softwareSystem = text(before.fields['软件系统']);
    const softwareType = text(before.fields['软件类型']);
    const row = await this.base.updateOfficialSubsystem(id, {
      子系统名称: subsystemDisplayName(softwareSystem, softwareType),
      服务地址: address, 经度: longitude, 纬度: latitude,
      软件系统: softwareSystem, 软件类型: softwareType,
      所属项目: [parsed.data.projectId],
    });
    return { record: await this.record(row) };
  }
  async remove(id: string): Promise<{ success: true }> {
    if (!/^rec[a-zA-Z0-9]+$/.test(id)) throw new BadRequestException('子系统标识无效');
    const [ticketRef] = await this.db.select({ id: ticket.id }).from(ticket)
      .where(sql`COALESCE(${ticket.deliveryFields}->'subsystemIds', '[]'::jsonb) @> ${JSON.stringify(['base:' + id])}::jsonb`)
      .limit(1);
    if (ticketRef) throw new ConflictException('该子系统已被交付工单关联，不能删除');
    const [licenseRef] = await this.db.select({ id: licenseApply.id }).from(licenseApply)
      .where(sql`${licenseApply.applyPayload}::text LIKE ${'%' + id + '%'}`)
      .limit(1);
    if (licenseRef) throw new ConflictException('该子系统已被软件授权申请引用，不能删除');
    await this.base.deleteOfficialSubsystem(id);
    return { success: true };
  }
}
