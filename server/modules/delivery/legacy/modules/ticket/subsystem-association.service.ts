import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, Optional } from '@nestjs/common';
import { DRIZZLE_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { and, eq, sql } from 'drizzle-orm';
import {
  channelCountSchema, normalizeSubsystemCounts, parkingSpaceCountSchema, subsystemCountRules,
} from '@shared/subsystem-management';
import { z } from 'zod';
import { readDeliveryFieldValues } from '@shared/delivery-source/delivery-fields';
import { saveSubsystemAssociationSchema, type SubsystemAssociationDocument } from '@shared/delivery-source/subsystem-association';
import { buildTicketAudit, buildTransitionChanges, type TicketAuditChange } from '@shared/delivery-source/ticket-audit';
import { staff, ticket, ticketLog, serviceProject, sysParam } from '../../database/schema';
import { DeliveryDirectoryService } from '../../../directory.service';
import { DeliveryFieldsService } from './delivery-fields.service';
import { DeliverySubsystemReader } from './delivery-subsystem-reader.service';
import type { TicketRow } from './ticket-support.service';
import { DebugReadinessService } from '../../../debug-readiness.service';
import { DebugTaskNotificationService } from '../../../debug-task-notification.service';
import { isDebugPreparationComplete, isExternalDebugStaff } from '../../../debug-preparation';
import { employeeStaffId, staffForEmployee } from '../../../../employee-auth/employee-actor';

const querySchema = z.object({
  search: z.string().trim().max(200).optional(),
  cursor: z.string().max(2000).optional(),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  projectRecordId: z.string().regex(/^rec[a-zA-Z0-9]+$/).optional(),
}).strict();
type Database = Pick<PostgresJsDatabase, 'select'>;
@Injectable()
export class SubsystemAssociationService {
  constructor(
    @Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase,
    private readonly fields: DeliveryFieldsService,
    private readonly reader: DeliverySubsystemReader,
    @Optional() private readonly directory?: DeliveryDirectoryService,
    @Optional() private readonly readiness?: DebugReadinessService,
    @Optional() private readonly debugNotifications?: DebugTaskNotificationService,
  ) {}
  private async gridPreparation(db: Database, row: TicketRow) {
    if (!row.needConstruction || row.dispatchMode === 'none') return null;
    const [parameter] = await db.select().from(sysParam)
      .where(eq(sysParam.paramKey, 'delivery-project-association:' + row.id));
    if (!parameter) return null;
    try {
      const job = JSON.parse(parameter.paramValue) as { mode?: string; gridStaffId?: string; state?: string };
      return job.mode === 'grid-preparation' && ['pending', 'complete'].includes(job.state ?? '') &&
        job.gridStaffId ? job : null;
    } catch { return null; }
  }
  private constructionPreparation(row: TicketRow) {
    return row.currentNode === 'construction' &&
      ['pending_dispatch', 'pending_construction', 'pending_debug_approval', 'pending_accept', 'accepted', 'appointed', 'in_progress', 'pending_internal_acceptance'].includes(row.status);
  }
  private async access(db: Database, row: TicketRow, user: string, manager: boolean) {
    if (manager) return true;
    const values = readDeliveryFieldValues(row.deliveryFields ?? {});
    const assigned = values.debugStaffId || (row.currentNode === 'debugging' ? row.handlerStaffId : null);
    const [[actor], [assignedPerson], grid] = await Promise.all([
      db.select().from(staff).where(and(staffForEmployee(user), eq(staff.status, 'active'))).limit(1),
      assigned
        ? db.select().from(staff).where(eq(staff.id, assigned)).limit(1)
        : Promise.resolve([]),
      this.gridPreparation(db, row),
    ]);
    const managerFallback = !!actor && actor.id === values.projectManagerStaffId;
    const owner = managerFallback || (!!actor && !!assigned && actor.id === assigned && !isExternalDebugStaff(assignedPerson));
    const assistant = !!actor && actor.id === values.assistDebugStaffId;
    const gridOwner = !!actor && actor.id === grid?.gridStaffId;
    if (!manager && !owner && !assistant && !gridOwner) throw new ForbiddenException('仅管理人员、本网格办理人或当前调试人员可查看子系统关联');
    return manager || (owner && (row.currentNode === 'debugging' || this.constructionPreparation(row))) || gridOwner;
  }
  private async preAssociationAccess(row: TicketRow, user: string, manager: boolean): Promise<boolean> {
    if (manager) return true;
    const [parameter] = await this.db.select().from(sysParam)
      .where(eq(sysParam.paramKey, 'delivery-project-association:' + row.id));
    if (!parameter) return false;
    try {
      const job = JSON.parse(parameter.paramValue) as {
        state?: string; mode?: string; gridStaffId?: string; target?: string; userId?: string;
      };
      if (job.state !== 'pending') return false;
      const [actor] = await this.db.select().from(staff)
        .where(and(staffForEmployee(user), eq(staff.status, 'active'))).limit(1);
      if (!actor) return false;
      const values = readDeliveryFieldValues(row.deliveryFields ?? {});
      if (job.mode === 'grid-preparation' || job.gridStaffId) return actor.id === job.gridStaffId;
      if (job.target !== 'group') return job.userId === user || actor.id === values.projectManagerStaffId;
      return actor.id === values.projectManagerStaffId;
    } catch {
      return false;
    }
  }
  private async lockedReason(row: TicketRow): Promise<string> {
    if (!row.projectId) return '请先关联项目';
    const early = this.constructionPreparation(row);
    if (row.currentNode !== 'debugging' && !early) return '仅调试准备期或施工阶段允许调整子系统';
    if (row.dispatchMode === 'none') return '该工单无需调试';
    if (!early && !['pending_subsystem', 'pending_debug_approval', 'pending_debugging', 'pending_accept', 'accepted', 'appointed'].includes(row.status))
      return '调试已开始、已提交或工单已结束，关联只可查看';
    return '';
  }
  async preparationPermission(id: string, user: string, manager: boolean) {
    const { row, project } = await this.fields.context(id);
    return this.preparationPermissionFor(row, project, user, manager);
  }
  async preparationPermissionFor(
    row: TicketRow,
    project: typeof serviceProject.$inferSelect | null,
    user: string,
    manager: boolean,
  ) {
    const preProjectAllowed = !row.projectId && await this.preAssociationAccess(row, user, manager);
    const authorized = preProjectAllowed || await this.access(this.db, row, user, manager);
    const reason = preProjectAllowed ? '' : await this.lockedReason(row);
    const mapped = this.reader.projectReference(project, false);
    const lockedReason = preProjectAllowed ? '' : reason || (!authorized ? '协助调试人员只可查看' :
      !mapped ? '工单项目缺少正式Base项目映射，请先核实项目' : '');
    return { canEdit: !lockedReason, lockedReason };
  }
  async creationContext(id: string, user: string, manager: boolean, revision?: number) {
    const { row, project } = await this.fields.context(id);
    const authorized = await this.access(this.db, row, user, manager);
    if (!authorized) throw new ForbiddenException('仅本单项目负责人或当前调试人员可创建子系统');
    const reason = await this.lockedReason(row);
    if (reason) throw new ForbiddenException(reason);
    if (revision !== undefined && (row.deliveryRevision ?? 0) !== revision)
      throw new ConflictException('工单已更新，请刷新后重试；已创建档案仍会保留');
    if (!row.projectId || !project || !this.reader.projectReference(project, false))
      throw new BadRequestException('请先保存本单关联项目，再创建子系统');
    return { row, project };
  }
  async get(id: string, user: string, manager: boolean, query: unknown = {}): Promise<SubsystemAssociationDocument> {
    const parsed = querySchema.safeParse(query);
    if (!parsed.success) throw new BadRequestException('关联查询参数不正确');
    if (!manager && !employeeStaffId(user)) await this.directory?.syncIdentity(user);
    const { row, project } = await this.fields.context(id);
    const targetRecordId = parsed.data.projectRecordId;
    const preProjectAllowed = !row.projectId && !!targetRecordId &&
      await this.preAssociationAccess(row, user, manager);
    const authorized = preProjectAllowed || await this.access(this.db, row, user, manager);
    const reason = preProjectAllowed ? '' : await this.lockedReason(row);
    const saved = readDeliveryFieldValues(row.deliveryFields ?? {});
    const mapped = this.reader.projectReference(project, false);
    const pagePromise = preProjectAllowed
      ? this.reader.candidatesByRecord(targetRecordId!, parsed.data)
      : mapped && authorized && !reason
        ? targetRecordId && targetRecordId !== mapped
          ? this.reader.candidatesByRecord(targetRecordId, parsed.data)
          : this.reader.candidates(project, parsed.data)
        : Promise.resolve({ items: [], hasMore: false, nextCursor: undefined });
    const [selected, page] = await Promise.all([
      this.reader.selected(saved.subsystemIds, project?.id ?? '', project?.address ?? null, mapped),
      pagePromise,
    ]);
    const lockedReason = preProjectAllowed ? '' : reason || (!authorized ? '协助调试人员只可查看' : !mapped ? '工单项目缺少正式Base项目映射，请先核实项目' : '');
    for (const item of selected) {
      const snapshot = saved.subsystemCounts.find(c => c.subsystemId === item.id);
      item.channelCount = snapshot?.channelCount ?? null;
      item.parkingSpaceCount = snapshot?.parkingSpaceCount ?? item.parkingSpaceCount ?? null;
    }
    return { ticketId: id, revision: row.deliveryRevision ?? 0, projectRecordId: targetRecordId || mapped, canEdit: !lockedReason, lockedReason, selected, items: page.items, hasMore: page.hasMore, nextCursor: page.nextCursor };
  }
  async validateProjectRecordSelection(
    ids: string[], projectRecordId: string, projectId: string, address: string | null,
    counts?: Array<{ subsystemId: string; channelCount?: number | null; parkingSpaceCount?: number | null }>,
  ) {
    const validated = await this.reader.validateForRecord(ids, projectRecordId, projectId, address);
    return ids.map(id => {
      const item = validated.find(entry => entry.id === id)!;
      const input = counts?.find(entry => entry.subsystemId === id);
      const system = item.softwareSystem || item.productType || '';
      const rules = subsystemCountRules(system);
      const normalized = normalizeSubsystemCounts(system, {
        parkingSpaceCount: input?.parkingSpaceCount ?? item.parkingSpaceCount ?? null,
        channelCount: input?.channelCount ?? item.channelCount ?? null,
      });
      const space = parkingSpaceCountSchema.safeParse(normalized.parkingSpaceCount);
      if (!space.success || (rules.parkingSpaceCount && space.data == null))
        throw new BadRequestException(item.name + '：请填写有效车位数（1–1000000）');
      const channel = channelCountSchema.safeParse(normalized.channelCount);
      if (!channel.success || (rules.channelCount && channel.data == null))
        throw new BadRequestException(item.name + '：请填写有效通道数（1–1000）');
      return { subsystemId: item.id, channelCount: channel.data, carparkCount: null, parkingSpaceCount: space.data };
    });
  }
  async save(id: string, input: unknown, user: string, manager: boolean): Promise<SubsystemAssociationDocument> {
    const parsed = saveSubsystemAssociationSchema.safeParse(input);
    if (!parsed.success) throw new BadRequestException(parsed.error.issues[0]?.message ?? '关联参数不正确');
    if (!manager && !employeeStaffId(user)) await this.directory?.syncIdentity(user);
    const body = parsed.data, context = await this.fields.context(id);
    const current = readDeliveryFieldValues(context.row.deliveryFields ?? {});
    // Authorize before external archive requests; recheck again under the ticket lock.
    if (!await this.access(this.db, context.row, user, manager)) throw new ForbiddenException('协助调试人员只可查看');
    if ((context.row.deliveryRevision ?? 0) !== body.revision) throw new ConflictException('工单已更新，请刷新后重试');
    const reason = await this.lockedReason(context.row);
    if (reason) throw new BadRequestException(reason);
    const validated = await this.reader.validate(body.subsystemIds, context.project, current.subsystemIds);
    const legacy = await this.reader.selected(body.subsystemIds.filter(ref => !ref.startsWith('base:')), context.project?.id ?? '', context.project?.address ?? null);
    const selected = body.subsystemIds.map(ref => [...validated, ...legacy].find(item => item.id === ref)!);
    const beforeItems = current.subsystemIds.length
      ? await this.reader.selected(current.subsystemIds, context.project?.id ?? '', context.project?.address ?? null,
          this.reader.projectReference(context.project, false))
      : [];
    const counts = selected.map(item => {
      const previous = current.subsystemCounts.find(c => c.subsystemId === item.id);
      const input = body.counts?.find(c => c.subsystemId === item.id);
      const system = item.softwareSystem || item.productType || '';
      const rules = subsystemCountRules(system);
      const normalized = normalizeSubsystemCounts(system, input
        ? { parkingSpaceCount: input.parkingSpaceCount ?? null, channelCount: input.channelCount ?? null }
        : {
            parkingSpaceCount: previous?.parkingSpaceCount ?? item.parkingSpaceCount ?? null,
            channelCount: previous?.channelCount ?? item.channelCount ?? null,
          });
      const space = parkingSpaceCountSchema.safeParse(normalized.parkingSpaceCount);
      if (!space.success || (rules.parkingSpaceCount && space.data == null))
        throw new BadRequestException(item.name + '：请填写有效车位数（1–1000000）');
      const channel = channelCountSchema.safeParse(normalized.channelCount);
      if (!channel.success || (rules.channelCount && channel.data == null))
        throw new BadRequestException(item.name + '：请填写有效通道数（1–1000）');
      item.channelCount = channel.data;
      item.parkingSpaceCount = space.data;
      return {
        subsystemId: item.id, channelCount: channel.data,
        carparkCount: previous?.carparkCount ?? null, parkingSpaceCount: space.data,
      };
    });
    const page = this.reader.projectReference(context.project)
      ? await this.reader.candidates(context.project, { pageSize: 20 })
      : { items: [], hasMore: false, nextCursor: undefined };
    const wasPrepared = isDebugPreparationComplete(context.row);
    let shouldNotifyExecution = false;
    // This snapshot contains all external reads. No fallible Base request is made after commit.
    const response: SubsystemAssociationDocument = {
      ticketId: id, revision: body.revision, canEdit: true, lockedReason: '',
      projectRecordId: this.reader.projectReference(context.project, false),
      selected, items: page.items, hasMore: page.hasMore, nextCursor: page.nextCursor,
    };
    await this.db.transaction(async tx => {
      const [row] = await tx.select().from(ticket).where(eq(ticket.id, id)).for('update');
      if (!row || (row.deliveryRevision ?? 0) !== body.revision ||
        row.currentNode !== context.row.currentNode || row.status !== context.row.status ||
        row.projectId !== context.row.projectId || row.dispatchMode !== context.row.dispatchMode ||
        row.updatedAt.getTime() !== context.row.updatedAt.getTime())
        throw new ConflictException('工单版本或阶段已变化，请刷新后重试');
      if (!await this.access(tx, row, user, manager)) throw new ForbiddenException('当前调试负责人已变化，无法保存');
      const [project] = context.project
        ? await tx.select().from(serviceProject).where(eq(serviceProject.id, context.project.id)).for('share')
        : [];
      if (!project || project.source !== context.project?.source || project.projectNo !== context.project?.projectNo)
        throw new ConflictException('项目正式档案映射已变化，请刷新后重试');
      const reason = await this.lockedReason(row);
      if (reason) throw new BadRequestException(reason);
      const values = readDeliveryFieldValues(row.deliveryFields ?? {});
      const before = values.subsystemIds;
      const countsChanged = counts.some(c => {
        const old = values.subsystemCounts.find(entry => entry.subsystemId === c.subsystemId);
        return c.channelCount !== (old?.channelCount ?? null) ||
          c.parkingSpaceCount !== (old?.parkingSpaceCount ?? null);
      });
      const auditChanges: TicketAuditChange[] = [];
      const beforeNames = beforeItems.map(item => item.name || item.number || item.id);
      const afterNames = selected.map(item => item.name || item.number || item.id);
      if (JSON.stringify(before) !== JSON.stringify(body.subsystemIds))
        auditChanges.push({
          field: '关联子系统',
          before: beforeNames.length ? beforeNames.join('、') : '未关联',
          after: afterNames.length ? afterNames.join('、') : '未关联',
        });
      for (const item of selected) {
        const oldCount = values.subsystemCounts.find(entry => entry.subsystemId === item.id);
        const newCount = counts.find(entry => entry.subsystemId === item.id);
        if (!newCount) continue;
        const label = item.name || item.number || item.id;
        const oldSpace = oldCount?.parkingSpaceCount ?? null;
        const oldChannel = oldCount?.channelCount ?? null;
        if (oldSpace !== (newCount.parkingSpaceCount ?? null))
          auditChanges.push({
            field: `车位数（${label}）`,
            before: oldSpace === null ? '未填写' : String(oldSpace),
            after: newCount.parkingSpaceCount === null ? '未填写' : String(newCount.parkingSpaceCount),
          });
        if (oldChannel !== (newCount.channelCount ?? null))
          auditChanges.push({
            field: `通道数（${label}）`,
            before: oldChannel === null ? '未填写' : String(oldChannel),
            after: newCount.channelCount === null ? '未填写' : String(newCount.channelCount),
          });
      }
      values.subsystemIds = body.subsystemIds;
      values.subsystemCounts = counts;
      let preparationStatus: string = row.status;
      const preparing = ['pending_subsystem', 'pending_debug_approval', 'pending_debugging'].includes(row.status);
      if (row.currentNode !== 'construction' && preparing) {
        preparationStatus = this.readiness
          ? await this.readiness.preparationStatus({ ...row, deliveryFields: values })
          : row.status === 'pending_subsystem' ? 'pending_debugging' : row.status;
      }
      if (!countsChanged && JSON.stringify(before) === JSON.stringify(body.subsystemIds) && preparationStatus === row.status) return;
      const updated = await tx.update(ticket).set({
        deliveryFields: values, deliveryRevision: body.revision + 1,
        status: preparationStatus,
        updatedAt: new Date(Math.max(Date.now(), row.updatedAt.getTime() + 1)), updatedBy: user,
      }).where(and(eq(ticket.id, id), eq(ticket.currentNode, row.currentNode!), eq(ticket.status, row.status),
        sql`COALESCE(${ticket.deliveryRevision}, 0) = ${body.revision}`)).returning({ id: ticket.id });
      if (!updated.length) throw new ConflictException('工单已变化，请刷新后重试');
      const transitionChanges = buildTransitionChanges(row, { status: preparationStatus }, 'delivery');
      await tx.insert(ticketLog).values({
        ticketId: id, action: 'subsystem_association', operator: user,
        content: JSON.stringify({ before, after: body.subsystemIds, revision: body.revision + 1, summary: '关联子系统调整为：' + selected.map(item => item.name + (item.parkingSpaceCount ? '（' + item.parkingSpaceCount + '车位）' : '') + (item.channelCount ? '（' + item.channelCount + '通道）' : '')).join('、'), changes: [...transitionChanges, ...auditChanges] }),
      });
      response.revision = body.revision + 1;
      shouldNotifyExecution = !wasPrepared &&
        ['construction', 'debugging'].includes(row.currentNode ?? '') &&
        !['pending_project', 'completed', 'closed', 'cancelled'].includes(preparationStatus) &&
        isDebugPreparationComplete({ projectId: row.projectId, deliveryFields: values }) &&
        !!(values.debugStaffId || row.handlerStaffId);
    });
    if (shouldNotifyExecution) {
      await this.debugNotifications?.notifyExecutionReady(id, user);
    }
    return response;
  }

  async describeNames(ids: string[], project: { id: string; address: string | null } | null, projectReference?: string) {
    if (!ids.length) return [];
    try {
      const items = await this.reader.selected(ids, project?.id ?? '', project?.address ?? null, projectReference);
      return items.map(item => item.name || item.number || item.id);
    } catch {
      return ids;
    }
  }

  async autoAssociateProjectSubsystems(id: string, user: string) {
    const { row, project } = await this.fields.context(id);
    if (!project) return false;
    if (!this.reader.projectReference(project, false)) return false;
    const candidates = await this.reader.candidates(project, { pageSize: 100 });
    const items = candidates.items.filter(item => !item.missingFields?.length);
    // Keep the whole selection pending if any required count needs confirmation.
    if (candidates.hasMore || items.some(item => {
      const system = item.softwareSystem || item.productType || '';
      const rules = subsystemCountRules(system);
      return (rules.parkingSpaceCount && !item.parkingSpaceCount) ||
        (rules.channelCount && !item.channelCount);
    })) return false;
    const valid = items.map(item => item.id);
    if (!valid.length) return false;
    const current = readDeliveryFieldValues(row.deliveryFields ?? {});
    const subsystemIds = [...new Set([...current.subsystemIds, ...valid])];
    if (subsystemIds.length === current.subsystemIds.length) return false;
    return this.db.transaction(async tx => {
      const [locked] = await tx.select().from(ticket).where(eq(ticket.id, id)).for('update');
      if (!locked || (locked.deliveryRevision ?? 0) !== (row.deliveryRevision ?? 0)) return false;
      const values = readDeliveryFieldValues(locked.deliveryFields ?? {});
      values.subsystemIds = subsystemIds;
      for (const item of items) if (!current.subsystemIds.includes(item.id)) {
        const normalized = normalizeSubsystemCounts(item.softwareSystem || item.productType || '', item);
        values.subsystemCounts.push({
          subsystemId: item.id, channelCount: normalized.channelCount, carparkCount: null,
          parkingSpaceCount: normalized.parkingSpaceCount,
        });
      }
      const updated = await tx.update(ticket).set({
        deliveryFields: values,
        deliveryRevision: (locked.deliveryRevision ?? 0) + 1,
        updatedAt: new Date(),
        updatedBy: user,
      }).where(eq(ticket.id, id)).returning({ id: ticket.id });
      if (!updated.length) return false;
      await tx.insert(ticketLog).values({
        ticketId: id,
        action: 'subsystem_association',
        operator: user,
        content: JSON.stringify({ before: current.subsystemIds, after: subsystemIds, automatic: true, summary: '项目提交后自动关联项目子系统' }),
      });
      return true;
    });
  }
}
