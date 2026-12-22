import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable } from '@nestjs/common';
import { AuthNPaasService, DRIZZLE_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { and, eq, inArray, isNotNull, sql } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { readDeliveryFieldValues, resolveDebugBriefingFiles } from '@shared/delivery-source/delivery-fields';
import { getTicketStatusLabel, type DeliveryNode } from '@shared/delivery-source/api.interface';
import type { DebugTransferDocument, DebugTransferBriefing, DebugBriefingDocument, ExternalDebugTransferDocument, ExternalDebugTransferResult } from '@shared/delivery-source/debugging-transfer';
import { briefingFilesFor } from '../../../briefing-files.config';
import { DebugTaskNotificationService, debugExecutionUrl } from '../../../debug-task-notification.service';
import { isDebugPreparationComplete } from '../../../debug-preparation';
import { isExternalDebugTicketById } from './external-debug-ticket';
import { DeliveryBotService } from '../../../delivery-bot.service';
import { ProviderAssignmentService } from '../../../provider-assignment.service';
import { staff, ticket, ticketLog } from '../../database/schema';
import { DebuggingExecutionService } from './debugging-execution.service';
import { debugRequirements } from './mobile-work.info';
import { TicketSupportService, type TicketRow } from './ticket-support.service';
import { DeliveryFieldsService } from './delivery-fields.service';
import { ProjectAssociationService } from '../../../project-association.service';
import { buildTicketAudit, type TicketAuditChange } from '@shared/delivery-source/ticket-audit';

const internalTypes = ['internal_engineer', 'internal_service', 'grid_staff', 'construction_manager', 'hq_dispatcher'];
const transferableStatuses = ['pending_construction', 'pending_subsystem', 'pending_debug_approval', 'pending_debugging', 'pending_accept', 'accepted', 'appointed', 'in_progress'];
const revision = z.object({ revision: z.number().int().nonnegative() }).strict();
const internalTransferInput = revision.extend({ staffId: z.uuid() });
const externalCompletionInput = revision.extend({
  staffId: z.uuid(),
  debugProjectListIds: z.array(z.string().trim().min(1).max(500)).min(1, '请选择调试交底资料').max(20).optional(),
  /** 旧客户端单值入参兼容；与 debugProjectListIds 二选一。 */
  debugProjectListId: z.string().trim().min(1).max(500).optional(),
}).strict();

function validateInput<T>(schema: z.ZodType<T>, input: unknown): T {
  const parsed = schema.safeParse(input);
  if (!parsed.success) throw new BadRequestException('转派参数不正确，请刷新后重试');
  return parsed.data;
}

@Injectable()
export class DebuggingTransferService {
  constructor(
    @Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase,
    private readonly support: TicketSupportService,
    private readonly debugging: DebuggingExecutionService,
    private readonly notifications: DebugTaskNotificationService,
    private readonly bot: DeliveryBotService,
    private readonly auth: AuthNPaasService,
    private readonly providers: ProviderAssignmentService,
    private readonly fields: DeliveryFieldsService,
    private readonly projectAssociation: ProjectAssociationService,
  ) {}

  private blockedReason(row: TicketRow) {
    if (row.ticketType !== 'delivery') return '仅交付工单支持调试转派';
    if (row.dispatchMode === 'none') return '本工单无需调试，不能转派调试服务商';
    if (row.status === 'pending_project') return '';
    if (!transferableStatuses.includes(row.status))
      return `当前工单为“${getTicketStatusLabel(row.status, 'delivery', row.currentNode as DeliveryNode | null)}”，该阶段不能转派调试服务商`;
    if (!row.projectId) return '当前阶段缺少关联项目，请先关联项目后再转派';
    if (!['construction', 'debugging'].includes(row.currentNode ?? ''))
      return '当前不在施工或调试节点，不能转派调试服务商';
    return '';
  }

  private isTransferable(row: TicketRow) {
    return !this.blockedReason(row);
  }

  private async permission(row: TicketRow, user: string, manager: boolean) {
    if (manager) return true;
    const actor = await this.debugging.actor(user);
    if (!actor) return false;
    const values = readDeliveryFieldValues(row.deliveryFields);
    const constructionStaff = values.constructionStaffId || (row.currentNode === 'construction' ? row.handlerStaffId : '');
    const isProjectManager = actor.id === values.projectManagerStaffId &&
      internalTypes.includes(actor.staffType);
    if (isProjectManager && await isExternalDebugTicketById(this.db, row.id)) return false;
    const isConstructionStaff = actor.id === constructionStaff &&
      internalTypes.includes(actor.staffType);
    return isProjectManager ||
      isConstructionStaff ||
      (actor.id === values.debugStaffId && internalTypes.includes(actor.staffType));
  }

  private async targetOptions(types: string[], requiresAccount: boolean) {
    const rows = await this.db.select({ id: staff.id, name: staff.name, phone: staff.phone }).from(staff)
      .where(and(eq(staff.status, 'active'), inArray(staff.staffType, types), ...(requiresAccount ? [isNotNull(staff.platformUserId)] : [])))
      .orderBy(staff.name);
    return rows.map(({ id, name, phone }) => {
      const value = (phone ?? '').trim();
      return { id, name, ...(/^[+\d][\d\s-]{4,}$/.test(value) ? { phone: value } : {}) };
    });
  }
  private async externalTargetOptions() {
    // 与施工服务商转派使用同一批服务商联系人选项；不因飞书账号绑定状态隐藏联系人。
    return (await this.providers.eligibleExternalStaff())
      .map(({ id, name, phone }) => ({ id, name, ...(phone && /^[+\d][\d\s-]{4,}$/.test(phone) ? { phone } : {}) }));
  }
  private async requireExternalAssignee(id: string, tx: PostgresJsDatabase) {
    const current = await this.providers.resolveExternalStaff(id);
    return this.providers.materializeExternalStaff(current, tx);
  }

  async get(id: string, user: string, manager: boolean): Promise<DebugTransferDocument> {
    const row = await this.support.getTicketOrThrow(id);
    const authorized = await this.permission(row, user, manager);
    const reason = authorized ? this.blockedReason(row) : '仅本单内部主调试人员、施工服务商或管理人员可发起转派';
    const allowed = !reason;
    const currentStaff = readDeliveryFieldValues(row.deliveryFields).debugStaffId;
    const external = allowed ? await this.notifications.getExternalTransfer(id) : null;
    const job = external?.transfer.revision === (row.deliveryRevision ?? 0) ? external?.job : null;
    return {
      ticketId: id, ticketNo: allowed ? row.ticketNo : '', title: allowed ? row.title : '',
      revision: row.deliveryRevision ?? 0, canTransfer: allowed,
      reason,
      internalOptions: allowed ? await this.targetOptions(internalTypes, true) : [],
      externalState: job && job.state !== 'completed' && job.state !== 'cancelled' ? job.state : null,
    };
  }

  private async requireInitiator(id: string, user: string, manager: boolean) {
    const row = await this.support.getTicketOrThrow(id);
    if (!await this.permission(row, user, manager)) throw new ForbiddenException('仅本单内部主调试人员、施工服务商或管理人员可发起转派');
    const reason = this.blockedReason(row);
    if (reason) throw new BadRequestException(reason);
    return row;
  }

  private async requireAssignee(id: string, types: string[], requiresAccount: boolean) {
    const [person] = await this.db.select().from(staff).where(eq(staff.id, id));
    if (!person || person.status !== 'active' || !types.includes(person.staffType) || (requiresAccount && !person.platformUserId))
      throw new BadRequestException(requiresAccount ? '请选择已绑定飞书的在岗内部调试人员' : '请选择在岗外部调试人员');
    return person;
  }

  private async updateTicket(tx: PostgresJsDatabase, row: TicketRow, operator: string, changes: Partial<typeof ticket.$inferInsert> = {}) {
    const version = row.deliveryRevision ?? 0;
    const updated = await tx.update(ticket).set({
      ...changes, deliveryRevision: version + 1, updatedAt: new Date(), updatedBy: operator,
    }).where(and(eq(ticket.id, row.id), sql`COALESCE(${ticket.deliveryRevision},0)=${version}`)).returning({ id: ticket.id });
    if (!updated.length) throw new ConflictException('工单已变更，请刷新后重试');
  }

  private async applyAssignment(
    tx: PostgresJsDatabase, row: TicketRow, person: typeof staff.$inferSelect,
    operator: string, action: 'debugging_internal_transfer' | 'debugging_external_transfer_completed',
    briefings?: DebugTransferBriefing[],
  ): Promise<{ reassigned: boolean; oldMessageId?: string }> {
    const fields = readDeliveryFieldValues(row.deliveryFields);
    const sourceStaffId = fields.debugStaffId;
    const [sourcePerson] = sourceStaffId
      ? await tx.select({ name: staff.name }).from(staff).where(eq(staff.id, sourceStaffId)).limit(1)
      : [];
    const previousName = sourcePerson?.name || (sourceStaffId ? '已指定服务商' : '未指定');
    await this.updateTicket(tx, row, operator, {
      deliveryFields: {
        ...fields, debugStaffId: person.id,
        ...(briefings?.length
          ? {
              debugProjectLists: briefings.map((briefing) => ({ name: briefing.name, url: briefing.url })),
              debugProjectList: briefings.map((briefing) => briefing.name).join('、').slice(0, 200),
              debugProjectListUrl: briefings.length === 1 ? briefings[0].url : '',
            }
          : {}),
      },
      ...(row.currentNode === 'debugging' ? { handlerStaffId: person.id } : {}),
    });
    // 工单还未关联项目时，关联项目待办由原办理人改派给新调试人员（外部服务商无飞书账号时维持项目负责人代填）。
    const reassignment = this.projectAssociation
      ? await this.projectAssociation.prepareTransferReassignment(tx, row, person)
      : { reassigned: false };
    const preparationTargetId = fields.projectManagerStaffId;
    if (isDebugPreparationComplete(row) && person.platformUserId) {
      await this.notifications.enqueueTransfer(tx, row.id, person.id, operator);
    } else if (!isDebugPreparationComplete(row) && preparationTargetId) {
      await this.notifications.enqueuePreparation(tx, row.id, preparationTargetId, operator, (row.deliveryRevision ?? 0) + 1);
    }
    const hasBriefing = (briefings?.length ?? 0) > 0 || resolveDebugBriefingFiles(fields).length > 0;
    if (!hasBriefing && row.dispatchMode !== 'none' && person.platformUserId) {
      await this.notifications.enqueueBriefing(tx, row.id, person.id, operator, (row.deliveryRevision ?? 0) + 1);
    }
    await tx.insert(ticketLog).values({
      ticketId: row.id, action, operator,
      content: buildTicketAudit(
        '调试服务商由 ' + previousName + ' 转派给 ' + person.name +
          (briefings?.length ? '，调试交底资料：' + briefings.map((briefing) => briefing.name).join('、') : '') +
          (reassignment.reassigned ? '，项目关联待办已改派给新调试人员' : '') +
          (isDebugPreparationComplete(row)
            ? person.platformUserId ? '，任务通知已排队' : '，由施工组转交执行工单链接'
            : preparationTargetId ? '，调试准备补齐通知已排队（项目负责人）' : '，缺少可通知的调试准备填写目标'),
        [
          { field: '调试服务商', before: previousName, after: person.name },
          ...(briefings?.length
            ? [{
                field: '调试交底资料',
                before: resolveDebugBriefingFiles(fields).map((file) => file.name).join('、') || '无',
                after: briefings.map((briefing) => briefing.name).join('、'),
              } satisfies TicketAuditChange]
            : []),
        ],
      ),
    });
    return reassignment;
  }
  /** 改派关联待办后：作废原办理人手里的旧卡片，并向新调试人员重发“请关联项目”卡片。 */
  private async afterTransferReassignment(id: string, operator: string,
    result: { reassigned: boolean; oldMessageId?: string }) {
    if (!result.reassigned) return;
    if (result.oldMessageId) {
      try {
        await this.bot.updateCard(result.oldMessageId, {
          header: {
            template: 'grey',
            title: { tag: 'plain_text', content: '交付工单：关联任务已改派' },
          },
          elements: [
            {
              tag: 'div',
              text: {
                tag: 'plain_text',
                content: '本单调试人员已变更，关联项目由新调试人员完成。',
              },
            },
          ],
        });
      } catch {
        /* 旧卡片更新失败不阻塞新卡片推送 */
      }
    }
    await this.projectAssociation.notify(id, operator);
  }

  private async canEditBriefing(row: TicketRow, user: string, manager: boolean) {
    if (row.ticketType !== 'delivery' || row.dispatchMode === 'none') return false;
    if (['completed', 'closed', 'cancelled'].includes(row.status)) return false;
    if (manager) return true;
    const actor = await this.debugging.actor(user);
    if (!actor) return false;
    const values = readDeliveryFieldValues(row.deliveryFields);
    return actor.id === values.debugStaffId || actor.id === values.projectManagerStaffId;
  }

  async briefingInfo(id: string, user: string, manager: boolean): Promise<DebugBriefingDocument> {
    const row = await this.support.getTicketOrThrow(id);
    const values = readDeliveryFieldValues(row.deliveryFields);
    const allowed = await this.canEditBriefing(row, user, manager);
    const options = briefingFilesFor('debugging');
    const stored = resolveDebugBriefingFiles(values);
    const selected = options.filter((file) =>
      stored.some((item) => item.name === file.name && (!item.url || item.url === file.url)));
    const reason = row.ticketType !== 'delivery' || row.dispatchMode === 'none'
      ? '本工单无需调试'
      : ['completed', 'closed', 'cancelled'].includes(row.status)
        ? '工单已结束，调试交底资料仅可查看'
        : '仅本单调试服务商或项目负责人可补充调试交底资料';
    return {
      ticketId: id, ticketNo: row.ticketNo, title: row.title,
      revision: row.deliveryRevision ?? 0,
      canEdit: allowed,
      ...(allowed ? {} : { reason }),
      options,
      selectedIds: selected.map((file) => file.id),
      items: stored.map((file) => ({ name: file.name, url: file.url })),
    };
  }

  async saveBriefing(id: string, input: unknown, user: string, manager: boolean) {
    const body = validateInput(z.object({
      revision: z.number().int().nonnegative(),
      debugProjectListIds: z.array(z.string().trim().min(1).max(500)).min(1, '请选择调试交底资料').max(20),
    }).strict(), input);
    const row = await this.support.getTicketOrThrow(id);
    if (row.dispatchMode === 'none') throw new BadRequestException('本工单无需调试');
    if (!(await this.canEditBriefing(row, user, manager)))
      throw new ForbiddenException('仅本单调试服务商或项目负责人可补充调试交底资料');
    if (body.revision !== (row.deliveryRevision ?? 0)) throw new ConflictException('工单已更新，请刷新后重试');
    const briefings = Array.from(new Set(body.debugProjectListIds)).map((key) => {
      const file = briefingFilesFor('debugging').find((item) => item.id === key);
      if (!file) throw new BadRequestException('调试交底资料选项无效，请重新选择');
      return file;
    });
    await this.db.transaction(async (tx) => {
      const values = readDeliveryFieldValues(row.deliveryFields);
      await this.updateTicket(tx, row, user, {
        deliveryFields: {
          ...values,
          debugProjectLists: briefings.map((file) => ({ name: file.name, url: file.url })),
          debugProjectList: briefings.map((file) => file.name).join('、').slice(0, 200),
          debugProjectListUrl: briefings.length === 1 ? briefings[0].url : '',
        },
      });
      await tx.insert(ticketLog).values({
        ticketId: id, action: 'debugging_briefing_saved', operator: user,
        content: buildTicketAudit('补充调试交底资料：' + briefings.map((file) => file.name).join('、'), [{
          field: '调试交底资料',
          before: resolveDebugBriefingFiles(values).map((file) => file.name).join('、') || '无',
          after: briefings.map((file) => file.name).join('、'),
        }]),
      });
    });
    await this.notifications.deliver(id);
    return this.briefingInfo(id, user, manager);
  }

  async internal(id: string, input: unknown, user: string, manager: boolean) {
    const body = validateInput(internalTransferInput, input);
    const row = await this.requireInitiator(id, user, manager);
    if (body.revision !== (row.deliveryRevision ?? 0)) throw new ConflictException('工单已更新，请刷新后重试');
    const person = await this.requireAssignee(body.staffId, internalTypes, true);
    const transferResult = await this.db.transaction(tx =>
      this.applyAssignment(tx, row, person, user, 'debugging_internal_transfer'));
    await this.afterTransferReassignment(id, user, transferResult);
    await this.notifications.deliver(id);
    return { ticketId: id, staffId: person.id };
  }

  async requestExternal(id: string, input: unknown, user: string, manager: boolean) {
    const body = validateInput(revision, input);
    const row = await this.requireInitiator(id, user, manager);
    const version = row.deliveryRevision ?? 0;
    const sourceStaffId = readDeliveryFieldValues(row.deliveryFields).debugStaffId;
    if (!sourceStaffId) throw new BadRequestException('当前工单尚未指定调试服务商');
    const existing = await this.notifications.getExternalTransfer(id);
    if (existing?.transfer.revision === version && existing.transfer.sourceStaffId === sourceStaffId &&
        existing.job.state !== 'cancelled' && existing.job.state !== 'completed' && [version, version - 1].includes(body.revision)) {
      if (body.revision === version) await this.notifications.retryExternalTransfer(existing);
      await this.notifications.deliver(id);
      return { ticketId: id, requestId: existing.transfer.requestId };
    }
    if (body.revision !== version) throw new ConflictException('工单已更新，请刷新后重试');
    const requestId = randomUUID();
    await this.db.transaction(async tx => {
      await this.updateTicket(tx, row, user);
      await this.notifications.enqueueExternalTransfer(tx, id, user, { requestId, revision: version + 1, sourceStaffId });
      await tx.insert(ticketLog).values({
        ticketId: id, action: 'debugging_external_transfer_requested', operator: user,
        content: '已申请外部调试转派，施工组飞书群待办已排队，当前调试服务商 ' + sourceStaffId,
      });
    });
    await this.notifications.deliver(id);
    return { ticketId: id, requestId };
  }

  private async externalAccess(id: string, requestId: string, user: string, manager = false) {
    const current = await this.notifications.getExternalTransfer(id);
    if (!current || current.transfer.requestId !== requestId || !current.transfer.chatId ||
        !['sent', 'completed'].includes(current.job.state)) throw new ForbiddenException('转派待办已失效或尚未发到施工组飞书群');
    if (!manager) {
      const [larkUser] = await this.auth.getBatchLarkUserIds([user]);
      if (!larkUser || !await this.bot.groupMember(current.transfer.chatId, larkUser))
        throw new ForbiddenException('仅接收本单转派待办的施工组飞书群成员可办理');
    }
    return current;
  }

  async externalInfo(id: string, requestId: string, user: string, manager = false): Promise<ExternalDebugTransferDocument> {
    const current = await this.externalAccess(id, requestId, user, manager);
    const row = await this.support.getTicketOrThrow(id);
    const complete = current.job.state === 'completed';
    const values = readDeliveryFieldValues(row.deliveryFields);
    const pending = !complete && this.isTransferable(row) && current.transfer.revision === (row.deliveryRevision ?? 0)
      && current.transfer.sourceStaffId === values.debugStaffId;
    // 与初次服务商确认共用正式 debugging 目录；旧名称/URL不匹配时只能查看、不能自动带入。
    const projectListOptions = pending ? briefingFilesFor('debugging') : [];
    const stored = resolveDebugBriefingFiles(values);
    const selected = projectListOptions.filter(
      (file) =>
        stored.some((briefing) => briefing.name === file.name && (!briefing.url || briefing.url === file.url)),
    );
    const completedBriefingItems = complete
      ? current.transfer.briefing?.debugProjectLists?.length
        ? current.transfer.briefing.debugProjectLists
        : current.transfer.briefing?.debugProjectList
          ? [{ name: current.transfer.briefing.debugProjectList, url: current.transfer.briefing.debugProjectListUrl || '' }]
          : []
      : [];
    const currentBriefings = complete ? completedBriefingItems : pending ? stored : [];
    return {
      ticketId: id, ticketNo: row.ticketNo, title: row.title, requestId,
      serviceAddress: pending ? values.serviceAddress || row.serviceAddress || null : null,
      debugRequirement: pending ? debugRequirements[row.dispatchMode ?? ''] ?? null : null,
      debugProjectList: currentBriefings.map((file) => file.name).join('、') || null,
      debugProjectListUrl: currentBriefings.length === 1 ? currentBriefings[0].url : null,
      debugProjectListItems: currentBriefings,
      revision: current.transfer.revision,
      projectListOptions,
      selectedDebugProjectListIds: selected.map((file) => file.id),
      selectedDebugProjectListId: selected[0]?.id ?? null,
      briefingReselectRequired: pending && stored.length > 0 && selected.length === 0,
      state: complete ? 'completed' : pending ? 'pending' : 'expired',
      options: pending ? await this.externalTargetOptions() : [],
      ...(complete ? { assigneeName: current.transfer.assigneeName, preparationRequired: !isDebugPreparationComplete(row) } : {}),
      ...(complete && isDebugPreparationComplete(row) ? { executionUrl: debugExecutionUrl(id) } : {}),
    };
  }

  async externalDetails(id: string, requestId: string, user: string, manager = false) {
    await this.externalAccess(id, requestId, user, manager);
    const [row, document] = await Promise.all([
      this.support.getTicketOrThrow(id),
      this.fields.get(id),
    ]);
    return {
      document,
      ticketNo: row.ticketNo,
      title: row.title,
      createdAt: row.createdAt.toISOString(),
    };
  }

  async completeExternal(id: string, requestId: string, input: unknown, user: string, manager = false): Promise<ExternalDebugTransferResult> {
    const body = validateInput(externalCompletionInput, input);
    const current = await this.externalAccess(id, requestId, user, manager);
    const row = await this.support.getTicketOrThrow(id);
    if (current.job.state !== 'sent' || body.revision !== current.transfer.revision ||
        current.transfer.revision !== (row.deliveryRevision ?? 0) || !this.isTransferable(row) ||
        current.transfer.sourceStaffId !== readDeliveryFieldValues(row.deliveryFields).debugStaffId)
      throw new ConflictException('工单已变更，此转派待办不能继续办理');
    const briefingKeys = body.debugProjectListIds?.length
      ? body.debugProjectListIds
      : body.debugProjectListId
        ? [body.debugProjectListId]
        : [];
    if (!briefingKeys.length) throw new BadRequestException('请选择调试交底资料');
    const briefings = Array.from(new Set(briefingKeys)).map((key) => {
      const file = briefingFilesFor('debugging').find((item) => item.id === key);
      if (!file) throw new BadRequestException('调试交底资料选项无效，请重新选择');
      return file;
    });
    const resultBriefing = {
      debugProjectList: briefings.map((briefing) => briefing.name).join('、'),
      debugProjectListUrl: briefings.length === 1 ? briefings[0].url : '',
      debugProjectLists: briefings.map((briefing) => ({ name: briefing.name, url: briefing.url })),
    };
    let transferResult: { reassigned: boolean; oldMessageId?: string } = { reassigned: false };
    const person = await this.db.transaction(async tx => {
      const person = await this.requireExternalAssignee(body.staffId, tx);
      transferResult = await this.applyAssignment(tx, row, person, user, 'debugging_external_transfer_completed', briefings);
      const completed = await this.notifications.completeExternalTransfer(tx, current, person.name, resultBriefing);
      if (!completed.length) throw new ConflictException('转派待办已变更，请刷新后重试');
      return person;
    });
    await this.afterTransferReassignment(id, user, transferResult);
    await this.notifications.deliver(id);
    const preparationRequired = !isDebugPreparationComplete(row);
    return {
      staffId: person.id, assigneeName: person.name, preparationRequired,
      ...(preparationRequired ? {} : { executionUrl: debugExecutionUrl(id) }), ...resultBriefing,
      debugProjectListItems: resultBriefing.debugProjectLists,
    };
  }
}
