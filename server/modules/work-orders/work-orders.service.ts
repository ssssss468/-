import {
  BadRequestException, ConflictException, ForbiddenException, Injectable, Logger,
  NotFoundException, type OnModuleDestroy, type OnModuleInit,
} from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import type { WorkAction, WorkOrderDetail, WorkPerson } from '../../../shared/work-orders';
import {
  activeTask, demoMode, onlineWorkPilot, pilotProject, type CustomerIdentity, type StaffIdentity, type StoredPhoto,
  type UploadedPhoto, type WorkOrder, type WorkTask,
} from './work-order.model';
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

function newTask(staff: StaffIdentity, at: string): WorkTask {
  return { id: randomUUID(), assignee: staff, status: 'waiting', assignedAt: at, notify: true };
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
  private queue = Promise.resolve<unknown>(undefined);
  private syncTimer?: ReturnType<typeof setInterval>;
  private readonly logger = new Logger(WorkOrdersService.name);
  constructor(readonly store: WorkStore, readonly directory: WorkDirectory) {}

  onModuleInit() {
    if (!workEnabled() || demoMode()) return;
    this.syncTimer = setInterval(() => {
      void this.serial(() => this.store.reconcile()).catch(() => this.logger.warn('工单同步暂不可用。'));
    }, 30000);
    this.syncTimer.unref();
  }
  onModuleDestroy() {
    if (this.syncTimer) clearInterval(this.syncTimer);
  }

  private serial<T>(fn: () => Promise<T>): Promise<T> {
    const next = this.queue.then(fn);
    this.queue = next.catch(() => undefined);
    return next;
  }

  private async save(ticket: WorkOrder) {
    await this.store.save(ticket);
    if (!demoMode()) {
      void this.serial(() => this.store.reconcile()).catch(() => this.logger.warn('工单同步将自动重试。'));
    }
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
    if (ticket.customerId !== customer.id) throw new NotFoundException('工单不存在。');
    return ticket;
  }

  private summary(ticket: WorkOrder, historical = false) {
    const { id, number, projectName, category, description, status, updatedAt } = ticket;
    const task = activeTask(ticket);
    return { id, number, projectName, category, description, status, updatedAt, historical,
      assignee: task ? asPerson(task.assignee) : undefined };
  }

  async list(actor: StaffIdentity) {
    const [own, waiting, handled] = await Promise.all([
      this.store.list('当前负责人ID', actor.id),
      this.dispatchPermission(actor) ? this.store.list('内部状态', '待派单') : [],
      this.store.handledBy(actor.id),
    ]);
    const items = new Map(handled.map((ticket) => [ticket.id, this.summary(ticket, true)]));
    for (const ticket of [...own, ...waiting]) items.set(ticket.id, this.summary(ticket));
    return [...items.values()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  private photos(ticket: WorkOrder, photos: StoredPhoto[], client: 'staff' | 'customer') {
    const base = client === 'staff' ? '/api/work-orders/' : '/api/customer/tickets/';
    return photos.map(({ id, name }) => ({ id, name, url: base + ticket.id + '/photos/' + id }));
  }

  async detail(id: string, actor: StaffIdentity): Promise<WorkOrderDetail> {
    const ticket = await this.get(id);
    const task = activeTask(ticket);
    const assigned = task?.assignee.id === actor.id;
    const canDispatch = ticket.status === 'unassigned' && this.dispatchPermission(actor);
    const historical = !assigned && !canDispatch && ticket.tasks.some((entry) =>
      entry.assignee.id === actor.id && Boolean(entry.acceptedAt) && entry.status === 'transferred');
    if (!assigned && !canDispatch && !historical) throw new NotFoundException('工单不存在或已转派。');
    const canHandle = assigned && task.status === 'accepted';
    const canAccept = assigned && task.status === 'waiting';
    const project = canHandle || canDispatch ? await this.directory.project(ticket.projectId) : undefined;
    return {
      ...this.summary(ticket, historical), address: ticket.address, contact: historical ? undefined : ticket.contact,
      mode: ticket.mode, checkIn: !historical && ticket.checkIn?.taskId === task?.id && ticket.checkIn ?
        { at: ticket.checkIn.at, distance: ticket.checkIn.distance, accuracy: ticket.checkIn.accuracy, pilot: ticket.checkIn.pilot } : undefined,
      resolution: ticket.resolution, photos: historical ? [] : this.photos(ticket, ticket.photos, 'staff'),
      customerPhotos: historical ? [] : this.photos(ticket, ticket.customerPhotos, 'staff'), history: ticket.history,
      candidates: project?.candidates.filter((person) => person.id !== task?.assignee.id).map(asPerson) ?? [],
      canAccept, canAssign: canDispatch || canHandle,
      canHandle, canCheckIn: Boolean(project?.site),
      pilot: onlineWorkPilot() && ticket.projectId === pilotProject(),
      demo: demoMode() ? project?.site : undefined,
    };
  }

  async action(id: string, actor: StaffIdentity, action: WorkAction) {
    await this.serial(async () => {
      const ticket = await this.forStaff(id, actor);
      const task = activeTask(ticket);
      const at = stamp();
      if (action.type === 'accept') {
        if (task?.status !== 'waiting') throw new ConflictException('工单已接单或不可接单。');
        task.status = 'accepted';
        task.acceptedAt = at;
        ticket.status = 'accepted';
        event(ticket, '接单', actor.name, at);
        if (ticket.timeline.at(-1)?.status === 'in_progress') {
          ticket.timeline.push({ status: 'in_progress', at, message: '新的服务人员已接单。' });
        } else {
          customerEvent(ticket, at, '服务人员已接单。');
        }
      } else if (action.type === 'assign') {
        if (ticket.status !== 'unassigned' && task?.status !== 'accepted') throw new ConflictException('请先接单再转派。');
        const reason = required(action.reason, 300, '派单原因');
        const project = await this.directory.project(ticket.projectId);
        const target = project.candidates.find((person) => person.id === action.staffId);
        if (!target || target.id === task?.assignee.id) throw new BadRequestException('请选择项目可用的其他服务人员。');
        if (task) { task.status = 'transferred'; task.endedAt = at; }
        ticket.tasks.push(newTask(target, at));
        ticket.checkIn = undefined;
        ticket.status = 'waiting';
        event(ticket, task ? '转派' : '人工派单', actor.name, at, target.name + ' · ' + reason);
        // Keep the public timeline monotonic when an accepted order changes handler.
        ticket.timeline.push({
          status: task ? 'in_progress' : 'submitted', at,
          message: task ? '已转交给其他服务人员，等待接单。' : '已安排服务人员，等待接单。',
        });
      } else {
        if (task?.status !== 'accepted') throw new ConflictException('请先接单。');
        if (action.type === 'mode') {
          if (action.mode !== 'remote' && action.mode !== 'onsite') throw new BadRequestException('请选择处理方式。');
          if (ticket.checkIn && ticket.mode !== action.mode) throw new ConflictException('已完成现场打卡，处理方式不能变更。');
          if (ticket.mode === action.mode && ticket.status === 'working') return;
          ticket.mode = action.mode;
          ticket.status = 'working';
          event(ticket, '选择处理方式', actor.name, at, action.mode === 'onsite' ? '上门处理' : '远程处理');
          customerEvent(ticket, at, action.mode === 'onsite' ? '服务人员将安排上门处理。' : '服务人员正在远程处理。');
        } else if (action.type === 'checkIn') {
          if (ticket.mode !== 'onsite') throw new ConflictException('请选择上门处理后再打卡。');
          if (ticket.checkIn?.taskId === task.id) throw new ConflictException('本次待办已完成上门打卡。');
          const { latitude, longitude, accuracy } = action;
          if (![latitude, longitude, accuracy].every(Number.isFinite) || Math.abs(latitude) > 90 ||
            Math.abs(longitude) > 180 || accuracy <= 0) throw new BadRequestException('定位数据无效，请重新定位。');
          const site = (await this.directory.project(ticket.projectId)).site;
          if (!site) throw new ConflictException('项目未配置签到坐标和半径，请联系管理员。');
          const meters = distance(latitude, longitude, site.latitude, site.longitude);
          if (accuracy > Math.min(100, site.radius)) throw new BadRequestException('定位精度不足，请在开阔处重试。');
          const pilot = onlineWorkPilot() && ticket.projectId === pilotProject();
        if (!pilot && meters > site.radius) throw new BadRequestException('当前位置不在项目签到范围内。');
          ticket.checkIn = { taskId: task.id, at, latitude, longitude, accuracy, distance: meters, pilot };
          event(ticket, '到场打卡', actor.name, at, pilot ? '试点打卡 · 已校验定位精度' : '距项目 ' + meters + ' 米');
          customerEvent(ticket, at, '服务人员已到场。');
        } else {
          throw new BadRequestException('工单操作不受支持。');
        }
      }
      ticket.updatedAt = at;
      await this.save(ticket);
    });
    if (action.type === 'assign') return { transferred: true as const };
    return this.detail(id, actor);
  }

  async complete(id: string, actor: StaffIdentity, body: Record<string, unknown>, files: UploadedPhoto[]) {
    await this.serial(async () => {
      const ticket = await this.forStaff(id, actor);
      const task = activeTask(ticket);
      if (ticket.status === 'closed') return;
      if (task?.status !== 'accepted' || !ticket.mode) throw new ConflictException('请先接单并选择处理方式。');
      if (ticket.mode === 'onsite' && (ticket.checkIn?.taskId !== task.id || !files.length))
        throw new ConflictException('上门工单需由当前处理人打卡并上传现场照片。');
      const cause = required(body.cause, 500, '问题原因');
      const solution = required(body.solution, 1000, '解决方式');
      checkPhotos(files);
      const at = stamp();
      ticket.photos = await this.store.upload(files);
      ticket.resolution = { cause, solution };
      ticket.status = 'closed';
      ticket.updatedAt = at;
      task.status = 'completed';
      task.endedAt = at;
      event(ticket, '提交结果并办结', actor.name, at);
      customerEvent(ticket, at, '处理已完成，可查看处理结果。');
      await this.save(ticket);
    });
    return this.detail(id, actor);
  }

  private publicTicket(ticket: WorkOrder) {
    const { id, number, projectName, category, description, createdAt, updatedAt, contact,
      resolution, timeline, appointmentAt, rating } = ticket;
    const task = activeTask(ticket);
    // Use the latest public event so reassignments do not reset the visible progress to submitted.
    const status = timeline.at(-1)?.status ?? customerStatuses[ticket.status];
    const staff = task?.acceptedAt ? task.assignee : undefined;
    return { id, number, projectName, category, description, createdAt, updatedAt, contact,
      resolution, timeline, appointmentAt, rating, status,
      serviceContact: staff ? { name: staff.name, phone: staff.phone } : undefined,
      attachments: this.photos(ticket, ticket.customerPhotos, 'customer') };
  }

  async customerList(customer: CustomerIdentity) {
    const items = await this.store.list('客户ID', customer.id);
    return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map((item) => this.publicTicket(item));
  }

  async customerDetail(id: string, customer: CustomerIdentity) {
    return this.publicTicket(await this.forCustomer(id, customer));
  }

  async create(customer: CustomerIdentity, body: Record<string, unknown>, files: UploadedPhoto[]) {
    return this.serial(async () => {
      const requestId = required(body.requestId, 36, '提单编号');
      if (!/^[a-f0-9-]{36}$/i.test(requestId)) throw new BadRequestException('提单编号无效。');
      // Scope the create key to the authenticated customer. Preserve UUID syntax for Base client_token.
      const digest = createHash('sha256').update(customer.id + ':' + requestId).digest('hex');
      const id = digest.slice(0, 8) + '-' + digest.slice(8, 12) + '-4' + digest.slice(13, 16) +
        '-8' + digest.slice(17, 20) + '-' + digest.slice(20, 32);
      const existing = await this.store.get(id);
      if (existing) return this.publicTicket(existing);
      const projectId = required(body.projectId, 80, '报修项目');
      if (!(await this.directory.projects(customer)).some((item) => item.id === projectId))
        throw new ForbiddenException('没有该项目的报修权限。');
      const project = await this.directory.project(projectId);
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
        category, description, contact, status: project.owner ? 'waiting' : 'unassigned',
        customerPhotos: await this.store.upload(files), photos: [],
        tasks: project.owner ? [newTask(project.owner, at)] : [],
        history: [], timeline: [], createdAt: at, updatedAt: at,
      };
      event(ticket, '提交报修', customer.name, at);
      if (project.owner) event(ticket, '按默认接单负责人派单', '系统', at, project.owner.name);
      customerEvent(ticket, at, '报修申请已提交。');
      await this.save(ticket);
      return this.publicTicket(ticket);
    });
  }

  async rate(id: string, customer: CustomerIdentity, body: Record<string, unknown>) {
    return this.serial(async () => {
      const ticket = await this.forCustomer(id, customer);
      if (ticket.status !== 'closed') throw new ConflictException('办结后可以评价。');
      if (ticket.rating) return this.publicTicket(ticket);
      const score = body.score;
      if (typeof score !== 'number' || !Number.isInteger(score) || score < 1 || score > 5)
        throw new BadRequestException('请选择有效评分。');
      const comment = typeof body.comment === 'string' ? body.comment.trim() : '';
      if (comment.length > 300) throw new BadRequestException('评价不能超过 300 字。');
      ticket.rating = { score, comment };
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
