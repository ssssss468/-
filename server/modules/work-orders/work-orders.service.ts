import {
  BadRequestException, ConflictException, ForbiddenException, Injectable, Logger,
  NotFoundException, type OnModuleDestroy, type OnModuleInit,
} from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import type { WorkAction, WorkAppointment, WorkArchiveDetail, WorkStatus, WorkCommunication, WorkOrderDetail, WorkPerson, WorkProjectProfile, WorkSchedule, WorkStage, WorkTransferResult } from '../../../shared/work-orders';
import {
  activeTask, appointment, demoMode, onlineWorkPilot, pilotProject, pilotStaff, taskStage, transferMessage, type CustomerIdentity, type StaffIdentity, type StoredPhoto,
  type UploadedPhoto, type WorkOrder, type WorkTask,
} from './work-order.model';
import { callLarkJson } from '../../common/lark-openapi';
import { markVisitCalendar } from './work-calendar';
import { dispatchPerson, recordExternalDispatch } from './external-dispatch';
import { WorkStore, workEnabled } from './work-store';
import { demoStaff, WorkDirectory } from './work-directory';


const stamp = () => new Date().toISOString();
const customerStatuses = { unassigned: 'submitted', waiting: 'submitted', accepted: 'accepted', working: 'in_progress', closed: 'completed' } as const;
const categories = ['设备故障', '软件异常', '其他问题'];

export function required(value: unknown, size: number, label: string) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > size)
    throw new BadRequestException('请填写有效的' + label + '。');
  return value.trim();
}

function checkPhotos(files: UploadedPhoto[]) {
  if (files.length > 3) throw new BadRequestException('最多上传 3 张照片。');
  for (const file of files) {
    const b = file.buffer;
    const png = b.subarray(0, 8).toString('hex') === '89504e470d0a1a0a';
    const jpeg = b.subarray(0, 3).toString('hex') === 'ffd8ff';
    const webp = b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP';
    const heif = b.subarray(4, 8).toString() === 'ftyp' && /^(heic|heix|mif1|msf1)$/.test(b.subarray(8, 12).toString());
    const mime = png ? 'image/png' : jpeg ? 'image/jpeg' : webp ? 'image/webp' : heif ? 'image/heic' : '';
    if (!mime || file.size > 10 * 1024 * 1024) throw new BadRequestException('请上传不超过 10 MB 的 JPG、PNG、WebP 或 HEIC 照片。');
    file.mimetype = mime;
  }
}
const asPerson = (staff: StaffIdentity): WorkPerson => ({ id: staff.id, name: staff.name, phone: staff.phone });

function outgoingTransfer(ticket: WorkOrder, actor: StaffIdentity) {
  const pending = activeTask(ticket);
  const previous = ticket.tasks.at(-2);
  return !demoMode() && pending?.status === 'waiting' && pending.notify &&
    (previous?.status === 'transferred' || previous?.status === 'cancelled') &&
    previous.assignee.id === actor.id ? pending : undefined;
}

function newTask(staff: StaffIdentity, at: string, stage: WorkStage = 'intake'): WorkTask {
  return { id: randomUUID(), assignee: staff, status: 'waiting', assignedAt: at, stage, notify: true };
}
const appointmentTime = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai',
  month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' });
function pendingVisitToken(ticket: WorkOrder) {
  if (ticket.visit?.confirmed || ticket.status === 'closed' || ticket.checkIn || !ticket.appointmentAt || !appointment(ticket)) return undefined;
  return ticket.visit?.token ?? createHash('sha256').update(ticket.id + ':' + ticket.appointmentAt + ':' + (activeTask(ticket)?.id ?? '')).digest('base64url');
}
function overlaps(a: WorkAppointment, b: WorkAppointment) {
  return Date.parse(a.start) < Date.parse(b.end) && Date.parse(a.end) > Date.parse(b.start);
}
function event(ticket: WorkOrder, label: string, actor: string, at: string, note?: string) {
  ticket.history.push({ id: randomUUID(), label, actor, at, note });
}
function customerEvent(ticket: WorkOrder, at: string, message: string) {
  ticket.timeline.push({ status: customerStatuses[ticket.status], at, message });
}
function distance(lat: number, lon: number, toLat: number, toLon: number) {
  const rad = Math.PI / 180;
  const a = Math.sin((toLat - lat) * rad / 2) ** 2 +
    Math.cos(lat * rad) * Math.cos(toLat * rad) * Math.sin((toLon - lon) * rad / 2) ** 2;
  return Math.round(6371000 * 2 * Math.asin(Math.sqrt(Math.min(1, a))));
}

@Injectable()
export class WorkOrdersService implements OnModuleInit, OnModuleDestroy {
  private readonly queues = new Map<string, Promise<void>>();
  private syncTimer?: ReturnType<typeof setInterval>;
  private reconciling = false;
  private readonly logger = new Logger(WorkOrdersService.name);
  constructor(
    readonly store: WorkStore,
    readonly directory: WorkDirectory,
  ) {}

  onModuleInit() {
    if (!workEnabled() || demoMode()) return;
    const reconcile = () => {
      if (this.reconciling) return;
      this.reconciling = true;
      void this.store.reconcile((sync, id) => this.serial(id, sync)).catch(() => this.logger.warn('工单同步暂不可用。'))
        .finally(() => { this.reconciling = false; });
    };
    reconcile();
    this.syncTimer = setInterval(reconcile, 30000);
    this.syncTimer.unref();
  }
  onModuleDestroy() {
    if (this.syncTimer) clearInterval(this.syncTimer);
  }

  // Projection / calendar work on an unrelated order must not block the entire service.
  private serial<T>(key: string, fn: () => Promise<T>): Promise<T> {
    const next = (this.queues.get(key) ?? Promise.resolve()).then(fn);
    const done = next.then(() => undefined, () => undefined);
    this.queues.set(key, done);
    void done.then(() => { if (this.queues.get(key) === done) this.queues.delete(key); });
    return next;
  }

  private async save(ticket: WorkOrder, sendAssignment = false) {
    await this.store.save(ticket);
    const notification = sendAssignment ? await this.store.sendAssignment(ticket) : undefined;
    if (!demoMode()) {
      void this.serial(ticket.id, async () => {
        const current = await this.store.get(ticket.id);
        if (current) await this.store.sync(current);
      }).catch(() => this.logger.warn('工单同步将自动重试。'));
    }
    return notification;
  }

  private dispatchPermission(actor: StaffIdentity) {
    return demoMode() ? actor.id === demoStaff[0].id :
      (process.env.AISERVICE_TICKET_DISPATCHERS ?? '').split(',').map((id) => id.trim()).includes(actor.id);
  }

  private async get(id: string) {
    if (!/^[a-zA-Z0-9_-]{1,80}$/.test(id)) throw new NotFoundException('工单不存在。');
    const ticket = await this.store.get(id);
    if (!ticket) throw new NotFoundException('工单不存在。');
    return ticket;
  }

  private async forStaff(id: string, actor: StaffIdentity) {
    const ticket = await this.get(id);
    if (activeTask(ticket)?.assignee.id !== actor.id &&
      !(ticket.status === 'unassigned' && this.dispatchPermission(actor))) {
      throw new NotFoundException('工单不存在或已转派。');
    }
    return ticket;
  }

  private async forCustomer(id: string, customer: CustomerIdentity) {
    const ticket = await this.get(id);
    if (ticket.customerId !== customer.id || (customer.projectScope && ticket.projectId !== customer.projectScope))
      throw new NotFoundException('工单不存在。');
    return ticket;
  }

  private summary(ticket: WorkOrder, historical = false) {
    const { id, number, projectName, category, description, status, updatedAt } = ticket;
    const task = activeTask(ticket);
    return { id, number, projectName, category, description, status, updatedAt, historical,
      awaitingVisit: !historical && task?.status === 'accepted' && taskStage(ticket) === 'visit' && !!appointment(ticket) && !!ticket.visit?.confirmed && !ticket.checkIn,
      assignee: task ? asPerson(task.assignee) : undefined };
  }

  async list(actor: StaffIdentity) {
    const [own, handled] = await Promise.all([
      this.store.list('当前负责人ID', actor.id),
      this.store.handledBy(actor.id),
    ]);
    const items = new Map(handled.map((ticket) => [ticket.id, this.summary(ticket, true)]));
    for (const ticket of own) items.set(ticket.id, this.summary(ticket));
    return [...items.values()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async schedule(actor: StaffIdentity, day?: string): Promise<WorkSchedule> {
    const date = day ?? new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', dateStyle: 'short' }).format(new Date());
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new BadRequestException('请选择有效的日程日期。');
    const first = Date.parse(date + 'T00:00:00+08:00');
    if (!Number.isFinite(first) || new Date(first + 28800000).toISOString().slice(0, 10) !== date)
      throw new BadRequestException('请选择有效的日程日期。');
    const from = new Date(first).toISOString();
    const to = new Date(first + 7 * 86400000).toISOString();
    const [orders, calendar] = await Promise.all([this.store.list('当前负责人ID', actor.id), this.calendarBusy(actor, from, to)]);
    const visits = orders.flatMap((order) => {
      const booked = appointment(order);
      return booked && overlaps(booked, { start: from, end: to }) ?
        [{ id: order.id, number: order.number, projectName: order.projectName, status: order.status, appointment: booked }] : [];
    }).sort((a, b) => Date.parse(a.appointment.start) - Date.parse(b.appointment.start));
    return { from, to, visits, busy: calendar ?? [], calendarAvailable: calendar !== null };
  }

  private async calendarBusy(actor: StaffIdentity, from: string, to: string): Promise<WorkAppointment[] | null> {
    if (demoMode()) return null;
    try {
      const result = await callLarkJson({ operation: 'calendar.freebusy.list.workOrders' }, (client) =>
        client.calendar.freebusy.list({
          params: { user_id_type: 'open_id' },
          data: { user_id: actor.openId, time_min: from, time_max: to, only_busy: true },
        }));
      return (result.data?.freebusy_list ?? []).map((entry) => ({ start: entry.start_time, end: entry.end_time }));
    } catch {
      return null;
    }
  }

  private async scheduleVisit(ticket: WorkOrder, task: WorkTask, actor: StaffIdentity,
    action: Extract<WorkAction, { type: 'schedule' }>, at: string) {
    if (ticket.checkIn) throw new ConflictException('已经完成到场打卡，无法修改预约。');
    const stage = taskStage(ticket);
    if (stage === 'intake') this.recordCommunication(ticket, task, actor, action.communication, at);

    const previous = appointment(ticket);
    const duration = action.durationMinutes ?? (previous ? (Date.parse(previous.end) - Date.parse(previous.start)) / 60000 : 60);
    if (typeof action.start !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(action.start) ||
        ![30, 60, 90, 120].includes(duration))
      throw new BadRequestException('请填写有效的预约时间和时长。');
    const from = Date.parse(action.start);
    if (!Number.isFinite(from) || from <= Date.parse(at)) throw new BadRequestException('预约时间须晚于当前时间。');
    const booked = { start: new Date(from).toISOString(), end: new Date(from + duration * 60000).toISOString() };
    if ('staffId' in action) throw new BadRequestException('请刷新页面，使用转派上门功能。');
    const planned = await this.store.list('当前负责人ID', actor.id);
    if (planned.some((other) => {
      const slot = appointment(other);
      return other.id !== ticket.id && other.status !== 'closed' && slot && overlaps(booked, slot);
    })) throw new ConflictException('该服务人员在这段时间已有上门预约，请更换时间。');
    const applied = ticket.calendar?.applied;
    const scan = applied?.openId === actor.openId ?
      { start: applied.start < booked.start ? applied.start : booked.start, end: applied.end > booked.end ? applied.end : booked.end } : booked;
    const busy = await this.calendarBusy(actor, scan.start, scan.end);
    let oldSlotSkipped = false;
    if (busy?.some((slot) => {
      if (applied?.openId === actor.openId && !oldSlotSkipped &&
          Date.parse(slot.start) === Date.parse(applied.start) && Date.parse(slot.end) === Date.parse(applied.end)) {
        oldSlotSkipped = true;
        return false;
      }
      return overlaps(booked, slot);
    })) throw new ConflictException('上门人员的飞书日历在这段时间有忙碌安排，请更换时间。');

    ticket.mode = 'onsite';
    ticket.appointmentAt = booked.start;
    ticket.appointmentEnd = booked.end;
    if (previous?.start !== booked.start || previous?.end !== booked.end) {
      if (ticket.visit?.confirmed) ticket.previousVisit = ticket.visit.confirmed;
      ticket.visit = { token: randomUUID() };
      if (ticket.calendar) markVisitCalendar(ticket);
    }
    if (stage === 'intake') {
      task.status = 'completed';
      task.endedAt = at;
      const visit = newTask(actor, at, 'visit');
      visit.status = 'accepted';
      visit.acceptedAt = at;
      visit.notify = false;
      ticket.tasks.push(visit);
    }
    ticket.status = 'working';
    const summary = appointmentTime.format(new Date(from));
    event(ticket, previous ? '调整上门预约' : '确认上门预约', actor.name, at, summary);
    if (!ticket.visit?.confirmed)
      customerEvent(ticket, at, '拟上门时间为 ' + summary + '，请确认上门信息。');
  }

  private async transferVisit(ticket: WorkOrder, task: WorkTask, actor: StaffIdentity,
    action: Extract<WorkAction, { type: 'transferVisit' }>, at: string) {
    if (ticket.checkIn) throw new ConflictException('到场打卡后无法转派。');
    const staffId = required(action.staffId, 80, '上门人员');
    const providerId = required(action.providerId, 80, '转派服务商');
    const note = required(action.note ?? ('reason' in action ? action.reason : undefined), 300, '转派说明');
    const target = await this.directory.transferTarget(staffId);
    if (!actor.providerId || actor.providerId !== providerId || !target || target.id === actor.id || target.providerId !== actor.providerId)
      throw new BadRequestException('内部转派只能选择同一服务商下已绑定飞书账号的其他在岗人员。');
    const [provider] = await this.directory.transferProviders([target]);
    if (!provider) throw new BadRequestException('转派服务商不存在，请刷新后重试。');
    if (taskStage(ticket) === 'intake') this.recordCommunication(ticket, task, actor, action.communication, at);
    this.handoffVisit(ticket, task, actor, newTask(target, at, 'visit'), note, at, '内部转派上门', provider.name);
    if (ticket.externalDispatch?.status === 'assigned') {
      Object.assign(ticket.externalDispatch, {
        provider: { id: providerId, name: provider.name }, assignee: dispatchPerson(target), assignedAt: at,
      });
      recordExternalDispatch(ticket, 'reassigned', at);
    }
  }

  private async requestExternalVisit(ticket: WorkOrder, task: WorkTask, actor: StaffIdentity,
    action: Extract<WorkAction, { type: 'requestExternalVisit' }>, at: string) {
    if (ticket.checkIn) throw new ConflictException('到场打卡后无法申请外派。');
    const note = required(action.note, 300, '外派说明');
    const coordinator = await this.directory.externalCoordinator();
    if (!coordinator) throw new ConflictException('外派协调员未配置或未绑定可用飞书账号，请联系管理员。');
    if (taskStage(ticket) === 'intake') this.recordCommunication(ticket, task, actor, action.communication, at);
    const next = { ...newTask(coordinator, at, 'coordination'), originatingProviderId: actor.providerId };
    const existing = ticket.externalDispatch?.status === 'assigned' ? ticket.externalDispatch : undefined;
    if (existing) {
      Object.assign(existing, { coordinator: dispatchPerson(coordinator), status: 'awaiting_coordination', provider: null, assignee: null, assignedAt: null });
    } else {
      ticket.externalDispatch = {
        id: next.id, version: 0, status: 'awaiting_coordination', requestedAt: at,
        requestedBy: dispatchPerson(actor), coordinator: dispatchPerson(coordinator),
        provider: null, assignee: null, assignedAt: null, cancelledAt: null, completedAt: null,
      };
    }
    this.handoffVisit(ticket, task, actor, next, note, at, '申请外派上门');
    recordExternalDispatch(ticket, existing ? 'reassigned' : 'requested', at);
  }

  private async assignExternalVisit(ticket: WorkOrder, task: WorkTask, actor: StaffIdentity,
    action: Extract<WorkAction, { type: 'assignExternalVisit' }>, at: string) {
    const providerId = required(action.providerId, 80, '外派服务商');
    const target = await this.directory.transferTarget(required(action.staffId, 80, '上门人员'));
    if (!target || target.id === actor.id || target.providerId !== providerId || providerId === task.originatingProviderId)
      throw new BadRequestException('请选择外派服务商下已绑定飞书账号的在岗上门人员。');
    const [provider] = await this.directory.transferProviders([target]);
    if (!provider) throw new BadRequestException('外派服务商不存在，请刷新后重试。');
    const note = action.note ? required(action.note, 300, '派单留言') : '';
    const handoff = [task.transferMessage?.note, note].filter(Boolean).join('\n');
    this.handoffVisit(ticket, task, actor, newTask(target, at, 'visit'), handoff, at, '外派上门派单', provider.name);
    if (ticket.externalDispatch) {
      const reassigned = task.id !== ticket.externalDispatch.id;
      Object.assign(ticket.externalDispatch, {
        status: 'assigned', provider: { id: providerId, name: provider.name }, assignee: dispatchPerson(target), assignedAt: at,
      });
      recordExternalDispatch(ticket, reassigned ? 'reassigned' : 'assigned', at);
    }
  }

  private async recoverExternalDispatch(ticket: WorkOrder) {
    if (ticket.externalDispatch) return;
    const coordinator = ticket.tasks.filter((entry) => entry.stage === 'coordination').at(-1);
    if (!coordinator) return;
    const index = ticket.tasks.indexOf(coordinator);
    const requester = ticket.tasks[index - 1];
    if (!requester) return;
    const assignee = ticket.tasks.slice(index + 1).filter((entry) => entry.stage === 'visit').at(-1);
    const [provider] = assignee ? await this.directory.transferProviders([assignee.assignee]) : [];
    ticket.externalDispatch = {
      id: coordinator.id, version: 0, status: assignee ? 'assigned' : 'awaiting_coordination',
      requestedAt: coordinator.assignedAt, requestedBy: dispatchPerson(requester.assignee), coordinator: dispatchPerson(coordinator.assignee),
      provider: provider ? { id: provider.id, name: provider.name } : null,
      assignee: assignee ? dispatchPerson(assignee.assignee) : null, assignedAt: assignee?.assignedAt ?? null,
      cancelledAt: null, completedAt: null,
    };
  }

  private async cancelExternalVisit(ticket: WorkOrder, task: WorkTask, actor: StaffIdentity, reasonValue: string, at: string) {
    const dispatch = ticket.externalDispatch;
    if (!dispatch || dispatch.status === 'cancelled' || dispatch.status === 'completed' || ticket.checkIn)
      throw new ConflictException('当前没有可取消的未打卡外派。');
    const reason = required(reasonValue, 300, '取消外派说明');
    const requester = await this.directory.transferTarget(dispatch.requestedBy.id);
    if (ticket.visit?.confirmed) ticket.previousVisit = ticket.visit.confirmed;
    ticket.appointmentAt = undefined;
    ticket.appointmentEnd = undefined;
    ticket.visit = undefined;
    if (ticket.calendar) markVisitCalendar(ticket);
    ticket.mode = undefined;
    task.status = 'cancelled';
    task.endedAt = at;
    if (requester) {
      ticket.tasks.push({ ...newTask(requester, at), transferMessage: { from: actor.name, note: reason } });
    }
    ticket.status = requester ? 'waiting' : 'unassigned';
    dispatch.status = 'cancelled';
    dispatch.cancelledAt = at;
    event(ticket, '取消外派', actor.name, at, reason);
    ticket.timeline.push({ status: 'in_progress', at, message: '原上门安排已取消，服务人员将继续跟进。' });
    recordExternalDispatch(ticket, 'cancelled', at);
    return requester;
  }

  private handoffVisit(ticket: WorkOrder, task: WorkTask, actor: StaffIdentity, next: WorkTask,
    note: string, at: string, label: string, providerName?: string) {
    const previous = appointment(ticket);
    ticket.appointmentAt = undefined;
    ticket.appointmentEnd = undefined;
    if (ticket.visit?.confirmed) ticket.previousVisit = ticket.visit.confirmed;
    ticket.visit = undefined;
    if (ticket.calendar) markVisitCalendar(ticket);
    ticket.mode = 'onsite';
    task.status = 'transferred';
    task.endedAt = at;
    ticket.tasks.push({ ...next, transferMessage: { from: actor.name, note } });
    ticket.status = 'waiting';
    event(ticket, label, actor.name, at, [providerName, next.assignee.name, note].filter(Boolean).join(' · '));
    const arrangement = next.stage === 'coordination' ? '正在协调安排上门服务。' : '新的服务人员接单后将与您预约。';
    ticket.timeline.push({ status: 'in_progress', at, message: (previous ? '原预约已取消。' : '') + arrangement });
  }

  private visitDetails(ticket: WorkOrder) {
    const contact = ticket.visit?.confirmed;
    return contact ? { state: 'confirmed' as const, contact: { name: contact.name, phone: contact.phone, address: contact.address }, radius: contact.site.radius } :
      pendingVisitToken(ticket) ? { state: 'pending' as const } : undefined;
  }

  private photos(ticket: WorkOrder, photos: StoredPhoto[], client: 'staff' | 'customer' | 'archive') {
    const paths = { staff: '/api/work-orders/', customer: '/api/customer/tickets/', archive: '/api/work-archive/' };
    const base = paths[client];
    return photos.map(({ id, name }) => ({ id, name, url: base + ticket.id + '/photos/' + id }));
  }

  async detail(id: string, actor: StaffIdentity | Promise<StaffIdentity>): Promise<WorkOrderDetail> {
    // Resolve identity before reporting a lookup error or returning any fields.
    const ticket = this.get(id).then(value => ({ value }), (error: unknown) => ({ error }));
    const employee = await actor;
    const result = await ticket;
    if ('error' in result) throw result.error;
    return this.staffDetail(result.value, employee);
  }

  async archive(cursor?: string, status?: WorkStatus, keyword?: string, handler?: string, projectId?: string, day?: string) {
    const page = await this.store.archive(cursor, status, keyword, handler, projectId, day);
    return { next: page.next, orders: page.orders.map((ticket) => this.summary(ticket)) };
  }

  async archiveDetail(id: string): Promise<WorkArchiveDetail> {
    const ticket = await this.get(id);
    return {
      ...this.summary(ticket), createdAt: ticket.createdAt, contact: ticket.contact, visit: this.visitDetails(ticket),
      appointment: appointment(ticket), resolution: ticket.resolution,
      communication: ticket.history.filter((entry) => entry.communication).at(-1)?.communication,
      history: ticket.history.filter((entry) => entry.label !== '选择处理方式'),
      tasks: ticket.tasks.map(({ id, assignee, stage, status, assignedAt, acceptedAt, endedAt }) =>
        ({ id, assignee: assignee.name, stage, status, assignedAt, acceptedAt, endedAt })),
      customerPhotos: this.photos(ticket, ticket.customerPhotos, 'archive'),
      photos: this.photos(ticket, ticket.photos, 'archive'),
    };
  }

  async archivePhoto(id: string, photoId: string) {
    const ticket = await this.get(id);
    const photo = [...ticket.customerPhotos, ...ticket.photos].find((entry) => entry.id === photoId);
    if (!photo) throw new NotFoundException('照片不存在。');
    return photo;
  }

  async projectProfile(id: string, actor: StaffIdentity, fullProfile = false): Promise<WorkProjectProfile | { projectId: string }> {
    const ticket = await this.forStaff(id, actor);
    if (!demoMode() && fullProfile) return { projectId: ticket.projectId };
    const project = await this.directory.project(ticket.projectId, false);
    return {
      projectId: project.id, name: project.name, address: project.address,
      number: project.profile?.number ?? '', status: project.profile?.status ?? '',
      responsibility: project.profile?.responsibility ?? '', serviceScope: project.profile?.serviceScope ?? '',
      services: demoMode() ? [{ id: 'demo', name: '现场检查与故障处理', status: '服务中', scope: '' }] : [],
      serviceNote: project.profile?.serviceScope,
    };
  }

  private recordCommunication(ticket: WorkOrder, task: WorkTask, actor: StaffIdentity, input: unknown, at: string) {
    if (input === undefined && task.communication) return;
    const data = typeof input === 'object' && input !== null ? input : {};
    const situation = required('situation' in data ? data.situation : undefined, 500, '联系后了解的情况');
    const arrangement = required('arrangement' in data ? data.arrangement : undefined, 500, '后续安排');
    if (task.communication?.situation === situation && task.communication.arrangement === arrangement) return;
    const communication: WorkCommunication = { situation, arrangement };
    task.communication = communication;
    task.contactedAt = at;
    ticket.history.push({ id: randomUUID(), label: '提交沟通记录', actor: actor.name, at, communication });
    ticket.status = 'working';
    customerEvent(ticket, at, '服务人员已更新沟通记录和后续安排。');
  }

  private async staffDetail(ticket: WorkOrder, actor: StaffIdentity): Promise<WorkOrderDetail> {
    const task = activeTask(ticket);
    const assigned = task?.assignee.id === actor.id;
    const canDispatch = ticket.status === 'unassigned' && this.dispatchPermission(actor);
    const historical = !assigned && !canDispatch && ticket.tasks.some((entry) =>
      entry.assignee.id === actor.id && Boolean(entry.acceptedAt) && (entry.status === 'transferred' || entry.status === 'cancelled'));
    if (!assigned && !canDispatch && !historical) throw new NotFoundException('工单不存在或已转派。');
    const stage = taskStage(ticket);
    const canHandle = assigned && task.status === 'accepted' && stage !== 'coordination';
    const canAccept = assigned && task.status === 'waiting';
    const canAssignExternal = assigned && task.status === 'accepted' && stage === 'coordination';
    const canTransfer = canHandle && !ticket.checkIn;
    const [demoProject, candidates, coordinator] = await Promise.all([
      demoMode() && canHandle && stage === 'visit' && !ticket.checkIn ? this.directory.project(ticket.projectId, false) : undefined,
      canDispatch || canAssignExternal || canTransfer ? this.directory.transferCandidates() : [],
      canTransfer ? this.directory.externalCoordinator() : undefined,
    ]);
    const otherStaff = candidates.filter((person) => person.id !== task?.assignee.id);
    const outgoing = outgoingTransfer(ticket, actor);
    return {
      ...this.summary(ticket, historical), address: ticket.address, projectId: ticket.projectId,
      stage, contactedAt: task?.contactedAt, appointment: appointment(ticket),
      communication: task?.communication ?? ticket.history.filter((entry) => entry.communication).at(-1)?.communication,
      serviceResponsibility: ticket.serviceResponsibility,
      transferRestricted: onlineWorkPilot() && pilotStaff().length === 1,
      calendarSync: historical || !ticket.calendar ? undefined : ticket.calendar.pending ? 'pending' : 'synced',
      contact: historical ? undefined : ticket.contact,
      visit: historical ? undefined : this.visitDetails(ticket),
      mode: ticket.mode, checkIn: !historical && ticket.checkIn?.taskId === task?.id && ticket.checkIn ?
        { at: ticket.checkIn.at, distance: ticket.checkIn.distance, accuracy: ticket.checkIn.accuracy, pilot: ticket.checkIn.pilot } : undefined,
      resolution: ticket.resolution, rating: ticket.status === 'closed' ? ticket.rating : undefined,
      photos: historical ? [] : this.photos(ticket, ticket.photos, 'staff'),
      customerPhotos: historical ? [] : this.photos(ticket, ticket.customerPhotos, 'staff'),
      history: ticket.history.filter((entry) => entry.label !== '选择处理方式').map((entry) =>
        entry.label === '提交结果并办结' && !entry.resolution ? { ...entry, resolution: ticket.resolution } : entry),
      candidates: canDispatch ? otherStaff.map(asPerson) : [],
      transferProviders: canAssignExternal || canTransfer ? await this.directory.transferProviders(otherStaff.filter((person) =>
        canAssignExternal ? person.providerId !== task.originatingProviderId : person.providerId === actor.providerId)) : [],
      externalCoordinator: coordinator?.name,
      canAssignExternal,
      canCancelExternal: (canHandle || canAssignExternal) && !ticket.checkIn &&
        (ticket.externalDispatch ? ['assigned', 'awaiting_coordination'].includes(ticket.externalDispatch.status)
          : ticket.tasks.some((entry) => entry.stage === 'coordination')),
      transferMessage: assigned ? transferMessage(ticket) : undefined,
      transferNotification: outgoing ? { assignee: outgoing.assignee.name, status: outgoing.messageId ? 'sent' : 'pending' } : undefined,
      canAccept, canAssign: canDispatch,
      canHandle, canCheckIn: !!ticket.visit?.confirmed,
      pilot: onlineWorkPilot() && ticket.projectId === pilotProject(),
      demo: demoProject?.site,
    };
  }

  async action(id: string, actor: StaffIdentity, action: WorkAction): Promise<WorkOrderDetail | WorkTransferResult> {
    if (action.type === 'retryTransferNotification') {
      return this.serial(id, async () => {
        const ticket = await this.get(id);
        if (!outgoingTransfer(ticket, actor)) throw new ConflictException('当前工单没有可重发的转派卡片。');
        await this.store.sendAssignment(ticket);
        return this.staffDetail(ticket, actor);
      });
    }
    const perform = () => this.serial(id, async () => {
      const ticket = await this.forStaff(id, actor);
      const task = activeTask(ticket);
      const at = stamp();
      let changedHandler = false;
      if (action.type === 'accept') {
        if (task?.assignee.id === actor.id && task.status === 'accepted') return { ticket, transferred: false };
        if (task?.status !== 'waiting') throw new ConflictException('工单已接单或不可接单。');
        task.status = 'accepted';
        task.acceptedAt = at;
        if (task.messageId) task.acceptedCardPending = true;
        ticket.status = 'accepted';
        const coordination = task.stage === 'coordination';
        event(ticket, coordination ? '外派协调员接单' : '接单', actor.name, at);
        if (!coordination) {
          if (ticket.timeline.at(-1)?.status === 'in_progress') {
            ticket.timeline.push({ status: 'in_progress', at, message: '新的服务人员已接单。' });
          } else {
            customerEvent(ticket, at, '服务人员已接单。');
          }
        }
      } else if (action.type === 'assign') {
        if (ticket.status !== 'unassigned') throw new ConflictException('请在工单处理页选择转派上门。');
        const reason = required(action.reason, 300, '派单原因');
        const target = await this.directory.transferTarget(required(action.staffId, 80, '处理人员'));
        if (!target) throw new BadRequestException('请选择已绑定飞书账号的在岗服务人员。');
        ticket.tasks.push(newTask(target, at));
        ticket.status = 'waiting';
        changedHandler = target.id !== actor.id;
        event(ticket, '人工派单', actor.name, at, target.name + ' · ' + reason);
        customerEvent(ticket, at, '已安排服务人员，等待接单。');
      } else {
        if (task?.status !== 'accepted') throw new ConflictException('请先接单。');
        if (task.stage === 'coordination' && action.type !== 'assignExternalVisit' && action.type !== 'cancelExternalVisit')
          throw new ConflictException('当前节点需指定外派服务商和上门人员。');
        if (action.type === 'transferVisit' || action.type === 'requestExternalVisit' ||
            action.type === 'assignExternalVisit' || action.type === 'cancelExternalVisit')
          await this.recoverExternalDispatch(ticket);
        if (action.type === 'contact') {
          if (taskStage(ticket) !== 'intake') throw new ConflictException('当前工单已进入上门处理。');
          this.recordCommunication(ticket, task, actor, action.communication, at);
        } else if (action.type === 'mode') {
          if (taskStage(ticket) !== 'intake' || !task.contactedAt)
            throw new ConflictException('请先联系客户并登记。');
          if (action.mode !== 'remote') throw new BadRequestException('上门处理需要提交预约时间。');
          return { ticket, transferred: false };
        } else if (action.type === 'schedule') {
          await this.scheduleVisit(ticket, task, actor, action, at);
        } else if (action.type === 'transferVisit') {
          await this.transferVisit(ticket, task, actor, action, at);
          changedHandler = true;
        } else if (action.type === 'requestExternalVisit') {
          await this.requestExternalVisit(ticket, task, actor, action, at);
          changedHandler = activeTask(ticket)?.assignee.id !== actor.id;
        } else if (action.type === 'assignExternalVisit') {
          if (task.stage !== 'coordination') throw new ConflictException('仅当前外派协调员可外派上门。');
          await this.assignExternalVisit(ticket, task, actor, action, at);
          changedHandler = true;
        } else if (action.type === 'cancelExternalVisit') {
          const requester = await this.cancelExternalVisit(ticket, task, actor, action.reason, at);
          changedHandler = requester?.id !== actor.id;
        } else if (action.type === 'cancelVisit') {
          if (taskStage(ticket) !== 'visit' || !appointment(ticket) || ticket.checkIn)
            throw new ConflictException('仅未打卡的上门预约可以取消。');
          const reason = required(action.reason, 300, '取消原因');
          const lastIntake = ticket.tasks.filter((entry) => entry.stage === 'intake').at(-1);
          task.status = 'cancelled';
          task.endedAt = at;
          const next = newTask(actor, at);
          next.status = 'accepted';
          next.acceptedAt = at;
          next.notify = false;
          next.contactedAt = lastIntake?.contactedAt;
          next.communication = lastIntake?.communication;
          ticket.tasks.push(next);
          ticket.appointmentAt = undefined;
          ticket.appointmentEnd = undefined;
          if (ticket.visit?.confirmed) ticket.previousVisit = ticket.visit.confirmed;
          ticket.visit = undefined;
          ticket.mode = undefined;
          ticket.status = 'accepted';
          if (ticket.calendar) markVisitCalendar(ticket);
          event(ticket, '取消上门预约', actor.name, at, reason);
          customerEvent(ticket, at, '上门预约已取消，服务人员将继续跟进。');
        } else if (action.type === 'checkIn') {
          if (ticket.mode !== 'onsite' || taskStage(ticket) !== 'visit' || !appointment(ticket))
            throw new ConflictException('请先确认上门预约，再到场打卡。');
          if (ticket.checkIn?.taskId === task.id) throw new ConflictException('本次待办已完成上门打卡。');
          const { latitude, longitude, accuracy } = action;
          if (![latitude, longitude, accuracy].every(Number.isFinite) || Math.abs(latitude) > 90 ||
            Math.abs(longitude) > 180 || accuracy <= 0) throw new BadRequestException('定位数据无效，请重新定位。');
          const site = ticket.visit?.confirmed?.site;
          if (!site) throw new ConflictException('请等待客户确认上门地址。');
          const meters = distance(latitude, longitude, site.latitude, site.longitude);
          if (accuracy > Math.min(100, site.radius)) throw new BadRequestException('定位精度不足，请在开阔处重试。');
          if (meters > site.radius)
            throw new BadRequestException('当前位置距签到地址约 ' + meters + ' 米，需在 ' + site.radius + ' 米内。');
          ticket.checkIn = { taskId: task.id, at, latitude, longitude, accuracy, distance: meters };
          event(ticket, '到场打卡', actor.name, at, '距签到地址 ' + meters + ' 米');
          customerEvent(ticket, at, '服务人员已到场。');
        } else {
          throw new BadRequestException('工单操作不受支持。');
        }
      }
      ticket.updatedAt = at;
      const notification = await this.save(ticket, changedHandler || action.type === 'requestExternalVisit' ||
        action.type === 'cancelExternalVisit' || action.type === 'assign');
      return { ticket, transferred: changedHandler, notification };
    });
    const result = action.type === 'schedule' ? await this.serial('schedule:' + actor.id, perform) : await perform();
    if (result.transferred) return { transferred: true, notification: result.notification };
    return this.staffDetail(result.ticket, actor);
  }

  async complete(id: string, actor: StaffIdentity, body: Record<string, unknown>, files: UploadedPhoto[]) {
    const completed = await this.serial(id, async () => {
      const ticket = await this.forStaff(id, actor);
      const task = activeTask(ticket);
      if (ticket.status === 'closed') return ticket;
      if (task?.status !== 'accepted') throw new ConflictException('请先接单。');
      if (task.stage === 'coordination') throw new ConflictException('请先指定外派服务商与上门人员。');
      if (ticket.mode === 'onsite' && (ticket.checkIn?.taskId !== task.id || !files.length))
        throw new ConflictException('上门工单需由当前处理人打卡并上传现场照片。');
      if (ticket.mode !== 'onsite') this.recordCommunication(ticket, task, actor,
        body.situation === undefined && body.arrangement === undefined ? undefined :
          { situation: body.situation, arrangement: body.arrangement }, stamp());
      const cause = required(body.cause, 500, '问题原因');
      const solution = required(body.solution, 1000, '解决方式');
      checkPhotos(files);
      const at = stamp();
      await this.recoverExternalDispatch(ticket);
      ticket.photos = await this.store.upload(files);
      ticket.mode ??= 'remote';
      ticket.resolution = { cause, solution };
      ticket.status = 'closed';
      ticket.updatedAt = at;
      task.status = 'completed';
      task.endedAt = at;
      event(ticket, '提交结果并办结', actor.name, at, ticket.mode === 'onsite' ? '上门处理' : '远程处理');
      ticket.history.at(-1)!.resolution = ticket.resolution;
      customerEvent(ticket, at, '处理已完成，可查看处理结果。');
      if (ticket.externalDispatch?.status === 'assigned') {
        if (ticket.mode === 'onsite') {
          ticket.externalDispatch.status = 'completed';
          ticket.externalDispatch.completedAt = at;
          recordExternalDispatch(ticket, 'completed', at);
        } else {
          ticket.externalDispatch.status = 'cancelled';
          ticket.externalDispatch.cancelledAt = at;
          recordExternalDispatch(ticket, 'cancelled', at);
        }
      }
      await this.save(ticket);
      return ticket;
    });
    return this.staffDetail(completed, actor);
  }

  private publicTicket(ticket: WorkOrder) {
    const { id, number, projectName, category, description, createdAt, updatedAt, contact,
      resolution, timeline, appointmentAt, rating } = ticket;
    const task = activeTask(ticket);
    // Use the latest public event so reassignments do not reset the visible progress to submitted.
    const status = timeline.at(-1)?.status ?? customerStatuses[ticket.status];
    const staff = task?.acceptedAt && task.stage !== 'coordination' ? task.assignee : undefined;
    return { id, number, projectName, category, description, createdAt, updatedAt, contact,
      resolution, timeline, appointmentAt, rating, status,
      visit: this.visitDetails(ticket),
      communications: ticket.history.flatMap((entry) => entry.communication ? [{ at: entry.at, ...entry.communication }] : []),
      serviceContact: staff ? { name: staff.name, phone: staff.phone } : undefined,
      attachments: this.photos(ticket, ticket.customerPhotos, 'customer') };
  }

  async customerList(customer: CustomerIdentity) {
    const items = await this.store.list('客户ID', customer.id);
    return items.filter((item) => !customer.projectScope || item.projectId === customer.projectScope)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map((item) => this.publicTicket(item));
  }

  private async visitAddressOptions(ticket: WorkOrder, customer: CustomerIdentity) {
    const [project, orders] = await Promise.all([
      this.directory.project(ticket.projectId, false, customer), this.store.list('客户ID', customer.id),
    ]);
    const latest = orders.filter((order) => order.projectId === ticket.projectId)
      .flatMap((order) => [order.visit?.confirmed, order.previousVisit])
      .filter((contact) => contact !== undefined)
      .sort((a, b) => b.confirmedAt.localeCompare(a.confirmedAt))[0];
    const choices = new Map([
      ['project', { address: project.address, site: project.site, label: '系统登记地址' }],
      ['last', { address: latest?.address ?? '', site: latest?.site, label: '上次确认的地址' }],
    ]);
    return { project, choices };
  }

  async customerDetail(id: string, customer: CustomerIdentity) {
    const ticket = await this.forCustomer(id, customer);
    const result = this.publicTicket(ticket);
    const token = pendingVisitToken(ticket);
    if (!token) return result;
    const { choices } = await this.visitAddressOptions(ticket, customer);
    return {
      ...result, visitToken: token,
      visitAddresses: [...choices].flatMap(([id, option]) => option.address ?
        [{ id, label: option.label, address: option.address, hasLocation: !!option.site }] : []),
    };
  }

  async confirmVisit(id: string, customer: CustomerIdentity, body: Record<string, unknown>) {
    await this.serial(id, async () => {
      const ticket = await this.forCustomer(id, customer);
      if (ticket.visit?.confirmed && ticket.visit.token === body.token) return;
      const token = pendingVisitToken(ticket);
      if (!token || token !== body.token) throw new ConflictException('预约已变更，请刷新工单后确认。');
      const visit = ticket.visit ?? { token };
      ticket.visit = visit;
      const name = required(body.name, 40, '上门联系人');
      const phone = required(body.phone, 24, '联系电话');
      if (!/^\+?\d{7,15}$/.test(phone.replace(/[\s()-]/g, ''))) throw new BadRequestException('联系电话格式无效。');
      const { project, choices } = await this.visitAddressOptions(ticket, customer);
      const selected = typeof body.choice === 'string' ? choices.get(body.choice) : undefined;
      if (!selected?.address && body.choice !== 'new') throw new BadRequestException('请选择或填写上门地址。');
      const address = selected?.address || required(body.address, 200, '上门地址');
      const radius = project.checkInRadius ?? project.site?.radius ?? 200;
      let site = selected?.site && { ...selected.site, radius };
      if (!site) {
        const { latitude, longitude, accuracy } = body;
        if (typeof latitude !== 'number' || typeof longitude !== 'number' || typeof accuracy !== 'number' ||
            ![latitude, longitude, accuracy].every(Number.isFinite) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180 ||
            accuracy <= 0 || accuracy > Math.min(100, radius))
          throw new BadRequestException('请在上门地址现场获取有效定位。');
        site = { latitude, longitude, radius };
      }
      const at = stamp();
      visit.confirmed = { name, phone, address, site, confirmedAt: at };
      ticket.updatedAt = at;
      markVisitCalendar(ticket);
      event(ticket, '客户确认上门信息', customer.name, at, address);
      customerEvent(ticket, at, '上门联系人、电话及地址已确认。');
      await this.save(ticket);
    });
    return this.customerDetail(id, customer);
  }

  async create(customer: CustomerIdentity, body: Record<string, unknown>, files: UploadedPhoto[]) {
    const requestId = required(body.requestId, 36, '提单编号');
    return this.serial('create:' + customer.id + ':' + requestId, async () => {
      if (!/^[a-f0-9-]{36}$/i.test(requestId)) throw new BadRequestException('提单编号无效。');
      // Scope the create key to the authenticated customer. Preserve UUID syntax for Base client_token.
      const digest = createHash('sha256').update(customer.id + ':' + requestId).digest('hex');
      const id = digest.slice(0, 8) + '-' + digest.slice(8, 12) + '-4' + digest.slice(13, 16) +
        '-8' + digest.slice(17, 20) + '-' + digest.slice(20, 32);
      const projectId = required(body.projectId, 80, '报修项目');
      if (customer.projectScope && customer.projectScope !== projectId) throw new ForbiddenException('没有该项目的报修权限。');
      const existing = await this.store.get(id);
      if (existing) return this.publicTicket(await this.forCustomer(id, customer));
      if (!await this.directory.canReport(customer, projectId))
        throw new ForbiddenException('没有该项目的报修权限。');
      const project = await this.directory.project(projectId, true, customer);
      const category = required(body.category, 25, '问题类型');
      if (!categories.includes(category)) throw new BadRequestException('请选择有效的问题类型。');
      const contact = { name: required(body.contactName, 40, '联系人'), phone: required(body.contactPhone, 24, '联系电话') };
      if (!/^\+?\d{7,15}$/.test(contact.phone.replace(/[\s()-]/g, ''))) throw new BadRequestException('联系电话格式无效。');
      const description = required(body.description, 500, '故障描述');
      checkPhotos(files);
      const at = stamp();
      const ticket: WorkOrder = {
        id, requestId, number: 'AS-' + id.slice(0, 8).toUpperCase(),
        customerId: customer.id, projectId, projectName: project.name, address: project.address,
        serviceResponsibility: project.profile?.responsibility,
        category, description, contact, status: project.owner ? 'waiting' : 'unassigned',
        customerPhotos: await this.store.upload(files), photos: [],
        tasks: project.owner ? [newTask(project.owner, at)] : [],
        history: [], timeline: [], createdAt: at, updatedAt: at,
      };
      event(ticket, '提交报修', customer.name, at);
      if (project.owner) event(ticket, project.ownerSource === '项目指定' ? '按项目指定负责人派单' : project.ownerSource === '跟随经销商' ? '按经销商默认负责人派单' : '按网格默认负责人派单',
        '系统', at, project.owner.name);
      customerEvent(ticket, at, '报修申请已提交。');
      await this.save(ticket);
      return this.publicTicket(ticket);
    });
  }

  async rate(id: string, customer: CustomerIdentity, body: Record<string, unknown>) {
    return this.serial(id, async () => {
      const ticket = await this.forCustomer(id, customer);
      if (ticket.status !== 'closed') throw new ConflictException('办结后可以评价。');
      if (ticket.rating) return this.publicTicket(ticket);
      const comment = typeof body.comment === 'string' ? body.comment.trim() : '';
      if (comment.length > 300) throw new BadRequestException('评价不能超过 300 字。');
      const ratedAt = stamp();
      const validScore = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 5;
      if (body.scores !== undefined || body.resolved !== undefined) {
        if (typeof body.resolved !== 'boolean') throw new BadRequestException('请选择问题是否已解决。');
        const { attitude, technical, timeliness, clarity } = body.scores as Record<string, unknown> ?? {};
        if (!validScore(attitude) || !validScore(technical) || !validScore(timeliness) || !validScore(clarity))
          throw new BadRequestException('请填写四项有效评分。');
        const score = Math.round((attitude + technical + timeliness + clarity) / 4);
        ticket.rating = { score, comment, resolved: body.resolved, scores: { attitude, technical, timeliness, clarity }, ratedAt };
      } else {
        if (!validScore(body.score)) throw new BadRequestException('请选择有效评分。');
        ticket.rating = { score: body.score, comment, ratedAt };
      }
      await this.save(ticket);
      return this.publicTicket(ticket);
    });
  }

  async photo(id: string, photoId: string, identity: StaffIdentity | CustomerIdentity) {
    const staff = 'userId' in identity;
    const ticket = staff ? await this.forStaff(id, identity) : await this.forCustomer(id, identity);
    const matched = [...ticket.customerPhotos, ...(staff ? ticket.photos : [])].find((photo) => photo.id === photoId);
    if (!matched) throw new NotFoundException('照片不存在。');
    return matched;
  }
}
