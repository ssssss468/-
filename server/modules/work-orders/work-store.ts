import { DRIZZLE_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { WorkRuntime } from './work-runtime';
import { Inject, Optional, BadGatewayException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { callLarkFile, callLarkJson } from '../../common/lark-openapi';
import type { BaseFilter } from '../service-center/base.repository';
import { BASE_TOKEN } from '../service-center/service-center.config';
import { ids, text, type BaseRow } from '../service-center/base-value';
import { activeTask, appointment, demoMode, localWorkPilot, onlineWorkPilot, pilotProject, pilotStaff, transferMessage, type StoredPhoto, type UploadedPhoto, type WorkOrder } from './work-order.model';
import { randomUUID } from 'node:crypto';
import { syncVisitCalendar } from './work-calendar';
import { externalEndpoint, sendExternalDispatch } from './external-dispatch';
import { workStatuses, type WorkStatus } from '../../../shared/work-orders';

type WorkTable = 'orders' | 'tasks' | 'history';
type Fields = Record<string, unknown>;
const tableKeys: Record<WorkTable, string> = {
  orders: 'AISERVICE_WORK_ORDERS_TABLE', tasks: 'AISERVICE_WORK_TASKS_TABLE', history: 'AISERVICE_WORK_HISTORY_TABLE',
};
const taskVersion = (task: WorkOrder['tasks'][number]) => task.status + ':' + (task.messageId ?? '');
export const workEnabled = () => demoMode() || process.env.AISERVICE_TICKETS_ENABLED === 'true';

@Injectable()
export class WorkStore {
  private readonly logger = new Logger(WorkStore.name);
  private readonly memory = new Map<string, WorkOrder>();
  private readonly images = new Map<string, Buffer>();

  private readonly runtime?: WorkRuntime;
  private active = false;
  constructor(@Optional() @Inject(DRIZZLE_DATABASE) db?: PostgresJsDatabase) {
    if (db) this.runtime = new WorkRuntime(db);
  }

  async nativeStore() {
    if (!this.runtime || demoMode()) return;
    if (!this.active) this.active = await this.runtime.enabled();
    return this.active ? this.runtime : undefined;
  }

  ensure() {
    if ((onlineWorkPilot() && !pilotStaff().length) || !workEnabled() || (!demoMode() && Object.values(tableKeys).some((key) => !process.env[key]?.match(/^tbl[A-Za-z0-9]+$/)))) {
      throw new ServiceUnavailableException('员工工单尚未配置，请联系管理员。');
    }
  }

  private path(table: WorkTable) {
    return { app_token: BASE_TOKEN, table_id: process.env[tableKeys[table]]! };
  }

  private async search(table: WorkTable, field: string, value: string, limit = 100, operator: 'is' | 'contains' = 'is') {
    const rows: BaseRow[] = [];
    let cursor: string | undefined;
    do {
      const result = await callLarkJson({ operation: 'bitable.appTableRecord.search.workOrders' }, (client) =>
        client.bitable.appTableRecord.search({
          path: this.path(table), params: { page_size: Math.min(limit, 100), page_token: cursor },
          data: { filter: { conjunction: 'and', conditions: [{ field_name: field, operator, value: [value] }] } },
        }));
      if (!Array.isArray(result.data?.items)) throw new BadGatewayException('工单表返回格式异常。');
      rows.push(...result.data.items);
      const next = result.data.has_more ? result.data.page_token : undefined;
      if (result.data.has_more && (!next || next === cursor)) throw new BadGatewayException('工单表分页异常。');
      cursor = next;
    } while (cursor && rows.length < limit);
    return rows;
  }

  private async put(table: WorkTable, fields: Fields, key: string, rowId?: string) {
    const path = this.path(table);
    const url = '/open-apis/bitable/v1/apps/' + path.app_token + '/tables/' + path.table_id + '/records';
    const result = await callLarkJson({ operation: 'bitable.appTableRecord.write.workOrders' }, (client) =>
      client.request<{ code?: number; msg?: string; data?: { record?: BaseRow; records?: BaseRow[] } }>({
        url: rowId ? url + '/' + rowId : url + '/batch_create',
        method: rowId ? 'PUT' : 'POST', params: rowId ? undefined : { client_token: key },
        data: rowId ? { fields } : { records: [{ fields }] },
      }));
    const record = result.data?.record ?? result.data?.records?.[0];
    if (!record?.record_id) throw new BadGatewayException('工单保存结果待核对，请重试。');
    return record.record_id;
  }

  private decode(row: BaseRow): WorkOrder {
    const data = JSON.parse(text(row.fields['工单数据'])) as WorkOrder;
    return { ...data, rowId: row.record_id };
  }

  async list(field: '当前负责人ID' | '客户ID' | '工单ID' | '提单请求ID' | '同步状态' | '内部状态', value: string, limit = Infinity) {
    this.ensure();
    if (demoMode()) {
      return [...this.memory.values()].filter((ticket) => {
        switch (field) {
          case '当前负责人ID': return activeTask(ticket)?.assignee.id === value;
          case '客户ID': return ticket.customerId === value;
          case '工单ID': return ticket.id === value;
          case '提单请求ID': return ticket.requestId === value;
          case '内部状态': return workStatuses[ticket.status] === value;
          case '同步状态': return false;
        }
      }).slice(0, limit).map((ticket) => structuredClone(ticket));
    }
    const runtime = await this.nativeStore();
    if (runtime) return runtime.list(field, value, limit);
    const selected = pilotProject();
    return (await this.search('orders', field, value, limit)).map((row) => this.decode(row))
      .filter((ticket) => !selected || ticket.projectId === selected);
  }

  async handledBy(staffId: string): Promise<WorkOrder[]> {
    this.ensure();
    const handled = (ticket: WorkOrder) => ticket.tasks.some((task) =>
      task.assignee.id === staffId && Boolean(task.acceptedAt) && (task.status === 'transferred' || task.status === 'cancelled'));
    if (demoMode()) return [...this.memory.values()].filter(handled).map((order) => structuredClone(order));
    const runtime = await this.nativeStore();
    if (runtime) return runtime.handled(staffId);
    const tasks = await this.search('tasks', '处理人', staffId, Infinity, 'contains');
    const rowIds = [...new Set(tasks.filter((row) => ['已转派', '已取消'].includes(text(row.fields['待办状态'])))
      .flatMap((row) => ids(row.fields['工单'])))];
    const orders: WorkOrder[] = [];
    for (let offset = 0; offset < rowIds.length; offset += 100) {
      const result = await callLarkJson({ operation: 'bitable.appTableRecord.batchGet.workOrders' }, (client) =>
        client.bitable.appTableRecord.batchGet({
          path: this.path('orders'),
          data: { record_ids: rowIds.slice(offset, offset + 100), automatic_fields: false },
        }));
      for (const row of result.data?.records ?? []) {
        const ticket = this.decode(row);
        if (handled(ticket) && (!pilotProject() || ticket.projectId === pilotProject())) orders.push(ticket);
      }
    }
    return orders;
  }

  async archive(cursor?: string, status?: WorkStatus, keyword?: string, handler?: string, projectId?: string, day?: string): Promise<{ orders: WorkOrder[]; next?: string }> {
    this.ensure();
    const project = pilotProject() || projectId;
    if (pilotProject() && projectId && projectId !== project) return { orders: [] };
    const first = day ? Date.parse(day + 'T00:00:00+08:00') : undefined;
    const inDay = (order: WorkOrder) => first === undefined ||
      (Date.parse(order.createdAt) >= first && Date.parse(order.createdAt) < first + 86_400_000);
    if (demoMode()) {
      const orders = [...this.memory.values()].filter((order) =>
        inDay(order) && (!status || order.status === status) && (!project || order.projectId === project) &&
        (!keyword || order.number.includes(keyword.toUpperCase())) &&
        (!handler || activeTask(order)?.assignee.id === handler));
      return { orders: orders.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)) };
    }
    const runtime = await this.nativeStore();
    if (runtime) return runtime.archive(cursor, status, keyword, handler, project, first);
    const conditions: NonNullable<BaseFilter['conditions']> = [];
    if (project) conditions.push({ field_name: '项目', operator: 'contains', value: [project] });
    if (status) conditions.push({ field_name: '内部状态', operator: 'is', value: [workStatuses[status]] });
    if (keyword) conditions.push({ field_name: '工单号', operator: 'contains', value: [keyword.toUpperCase()] });
    if (handler) conditions.push({ field_name: '当前负责人ID', operator: 'is', value: [handler] });
    const result = await callLarkJson({ operation: 'bitable.appTableRecord.search.workArchive' }, (client) =>
      client.bitable.appTableRecord.search({
        path: this.path('orders'), params: { page_size: 30, page_token: cursor },
        data: { field_names: ['工单数据'], filter: conditions.length ? { conjunction: 'and', conditions } : undefined },
      }));
    if (!Array.isArray(result.data?.items)) throw new BadGatewayException('工单档案暂不可用。');
    const orders = result.data.items.map((row) => this.decode(row))
      .filter((order) => inDay(order) && (!project || order.projectId === project))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return { orders, next: result.data.has_more ? result.data.page_token : undefined };
  }

  async get(id: string) {
    return (await this.list('工单ID', id, 1))[0];
  }

  async save(ticket: WorkOrder) {
    this.ensure();
    if (demoMode()) {
      this.memory.set(ticket.id, structuredClone(ticket));
      return;
    }
    if (pilotProject() && ticket.projectId !== pilotProject()) throw new ServiceUnavailableException('仅试点项目可保存工单。');
    const runtime = await this.nativeStore();
    if (runtime) return runtime.save(ticket);
    await this.projectToBase(ticket);
  }

  private async projectToBase(ticket: WorkOrder) {
    const { rowId, ...snapshot } = ticket;
    const task = activeTask(ticket);
    ticket.rowId = await this.put('orders', {
      工单ID: ticket.id, 工单号: ticket.number, 提单请求ID: ticket.requestId, 客户ID: ticket.customerId,
      项目: [ticket.projectId], 客户联系人: [ticket.customerId],
      当前负责人: task ? [task.assignee.id] : [], 当前负责人ID: task?.assignee.id ?? '',
      内部状态: workStatuses[ticket.status], 同步状态: '待同步',
      问题描述: ticket.description, 问题原因: ticket.resolution?.cause ?? '',
      解决方式: ticket.resolution?.solution ?? '', 工单数据: JSON.stringify(snapshot),
      报修附件: ticket.customerPhotos.map((photo) => ({ file_token: photo.token })),
      处理照片: ticket.photos.map((photo) => ({ file_token: photo.token })),
    }, ticket.id, rowId);
  }

  private async upsert(table: 'tasks' | 'history', key: string, fields: Fields) {
    const rows = await this.search(table, '记录ID', key, 2);
    if (rows.length > 1) throw new BadGatewayException('工单同步记录重复。');
    await this.put(table, { 记录ID: key, ...fields }, key, rows[0]?.record_id);
  }

  async sendAssignment(ticket: WorkOrder): Promise<'sent' | 'pending' | undefined> {
    const pending = activeTask(ticket);
    if (demoMode() || !ticket.rowId || pending?.status !== 'waiting' || !pending.notify) return;
    if (pending.messageId) return 'sent';
    try {
      const messageId = await this.notify(ticket, pending.assignee.openId, pending.id);
      pending.messageId = messageId;
      try {
        await this.save(ticket);
      } catch (error) {
        delete pending.messageId;
        throw error;
      }
      return 'sent';
    } catch {
      this.logger.warn('工单 ' + ticket.number + ' 的飞书待接单卡片尚未确认发送。');
      return 'pending';
    }
  }

  async sync(ticket: WorkOrder) {
    if (demoMode()) return;
    const runtime = await this.nativeStore();
    if (!runtime) return this.flush(ticket);
    return runtime.projectOnce(ticket.id, async () => {
      const [current] = await runtime.list('工单ID', ticket.id, 1);
      if (current) await this.flush(current, runtime);
    });
  }

  private async flush(ticket: WorkOrder, runtime?: WorkRuntime) {
    if (runtime) {
      const creating = !ticket.rowId;
      await this.projectToBase(ticket);
      if (creating) await runtime.save(ticket);
    }
    if (!ticket.rowId) return;
    await this.deliverExternalEvents(ticket);
    const notification = await this.sendAssignment(ticket);
    const cardPending = await this.syncAcceptedCards(ticket);
    await syncVisitCalendar(ticket, () => this.save(ticket));
    const tasks = ticket.tasks.filter((task) => task.synced !== taskVersion(task));
    const history = ticket.history.slice(ticket.syncedHistory ?? 0);
    const writes = [
      ...tasks.map((task) => () => this.upsert('tasks', task.id, {
        工单: [ticket.rowId], 处理人: [task.assignee.id], 待办状态: {
          waiting: '待接单', accepted: '处理中', transferred: '已转派', completed: '已完成', cancelled: '已取消',
        }[task.status],
        派单时间: Date.parse(task.assignedAt), 接单时间: task.acceptedAt ? Date.parse(task.acceptedAt) : null,
        结束时间: task.endedAt ? Date.parse(task.endedAt) : null, 飞书消息ID: task.messageId ?? '',
      })),
      ...history.map((event) => () => this.upsert('history', event.id, {
        工单: [ticket.rowId], 操作: event.label, 操作人: event.actor,
        操作时间: Date.parse(event.at), 说明: event.resolution ?
          '问题原因：' + event.resolution.cause + '\n解决方式：' + event.resolution.solution : event.communication ?
          '联系后了解的情况：' + event.communication.situation + '\n后续安排：' + event.communication.arrangement : event.note ?? '',
      })),
    ];
    for (let offset = 0; offset < writes.length; offset += 5) {
      const results = await Promise.allSettled(writes.slice(offset, offset + 5).map((write) => write()));
      const failed = results.find((result) => result.status === 'rejected');
      if (failed?.status === 'rejected') throw failed.reason;
    }
    for (const task of tasks) task.synced = taskVersion(task);
    ticket.syncedHistory = ticket.history.length;
    const { rowId, ...snapshot } = ticket;
    await this.put('orders', {
      同步状态: notification === 'pending' || cardPending || ticket.externalDeliveries?.length ? '待同步' : '已同步',
      工单数据: JSON.stringify(snapshot),
    }, ticket.id, rowId);
    if (runtime) await runtime.save(ticket, notification === 'pending' || cardPending || !!ticket.externalDeliveries?.length);
  }

  private async deliverExternalEvents(ticket: WorkOrder) {
    const target = externalEndpoint();
    const deliveries = ticket.externalDeliveries;
    if (!target || !deliveries?.length) return;
    let attempted = false;
    for (let count = 0; count < 5; count++) {
      const next = deliveries[0];
      if (!next || (next.retryAt ?? 0) > Date.now()) break;
      attempted = true;
      try {
        await sendExternalDispatch(next.event, target);
        deliveries.shift();
      } catch {
        next.attempts += 1;
        next.retryAt = Date.now() + Math.min(30 * 2 ** Math.min(next.attempts - 1, 6), 1800) * 1000;
        this.logger.warn('外派事件投递待补发 ' + next.event.eventId + '，尝试次数 ' + next.attempts);
        break;
      }
    }
    if (attempted) {
      const runtime = await this.nativeStore();
      if (runtime) return runtime.save(ticket);
      const { rowId, ...snapshot } = ticket;
      await this.put('orders', { 工单数据: JSON.stringify(snapshot) }, ticket.id, rowId);
    }
  }

  async reconcile(serial: (sync: () => Promise<void>, id: string) => Promise<void>) {
    if (!workEnabled() || demoMode()) return;
    this.ensure();
    const pending = await this.list('同步状态', '待同步');
    const receiverReady = Boolean(externalEndpoint());
    for (const ticket of pending) {
      const pilot = pilotProject();
      if (pilot && ticket.projectId !== pilot) continue;
      const active = activeTask(ticket);
      const next = ticket.externalDeliveries?.[0];
      if (next && (!receiverReady || (next.retryAt ?? 0) > Date.now()) &&
          !ticket.calendar?.pending && ticket.syncedHistory === ticket.history.length &&
          ticket.tasks.every((task) => task.synced === taskVersion(task) && !task.acceptedCardPending) &&
          !(active?.status === 'waiting' && active.notify && !active.messageId)) continue;
      try {
        await serial(async () => {
          const current = await this.get(ticket.id);
          if (current) await this.sync(current);
        }, ticket.id);
      }
      catch { this.logger.warn('工单待办、处理记录、飞书通知或飞书日历仍待同步。'); }
    }
  }

  private async syncAcceptedCards(ticket: WorkOrder) {
    let pending = false;
    for (const task of ticket.tasks) {
      if (!task.acceptedCardPending || !task.messageId) continue;
      try {
        const messageId = task.messageId;
        await callLarkJson({ operation: 'im.message.patch.workOrders' }, (client) => client.im.message.patch({
          path: { message_id: messageId }, data: { content: this.assignmentContent(ticket, task, true) },
        }));
        delete task.acceptedCardPending;
      } catch {
        pending = true;
        this.logger.warn('工单 ' + ticket.number + ' 的飞书接单卡片待更新。');
      }
    }
    return pending;
  }

  private assignmentContent(ticket: WorkOrder, task: WorkOrder['tasks'][number], accepted = false) {
    const base = process.env.AISERVICE_EMPLOYEE_URL;
    const endpoint = base ? new URL(base) : undefined;
    const localPilot = localWorkPilot() && pilotProject() === ticket.projectId && endpoint?.protocol === 'http:' &&
      endpoint.hostname === 'localhost';
    if (!endpoint || (endpoint.protocol !== 'https:' && !localPilot))
      throw new ServiceUnavailableException('员工工单访问地址尚未配置。');
    const url = endpoint.toString().replace(/\/+$/, '') + '/my-work-orders/' + encodeURIComponent(ticket.id);
    const booked = appointment(ticket);
    const visit = task.stage === 'visit' && task === activeTask(ticket) && booked;
    const visitTime = visit ? new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(visit.start)) : '';
    const mobile = localPilot ? url : 'https://applink.feishu.cn/client/web_url/open?url=' + encodeURIComponent(url);
    const desktop = localPilot ? url : mobile + '&mode=window';
    const handoff = task === activeTask(ticket) ? transferMessage(ticket) : task.transferMessage;
    const action = accepted ? '已接单' : '待接单';
    return JSON.stringify({
      schema: '2.0',
      config: { width_mode: 'compact', enable_forward: false, update_multi: true },
      header: { template: 'blue', title: { tag: 'plain_text', content: '售后工单' } },
      body: { direction: 'vertical', elements: [
        { tag: 'div', text: { tag: 'plain_text', content: ticket.projectName + '\n工单号 ' + ticket.number + (visitTime ? '\n预约上门 · ' + visitTime : '') } },
        ...(task.stage === 'coordination' ? [{ tag: 'div', text: { tag: 'plain_text', content: '外派协调' } }] : []),
        ...(handoff ? [{ tag: 'div', text: { tag: 'plain_text', content: handoff.from + ' 的转派说明\n' + handoff.note } }] : []),
        { tag: 'button', text: { tag: 'plain_text', content: action }, type: accepted ? 'default' : 'primary_filled', width: 'fill',
          behaviors: [{ type: 'open_url', default_url: url, pc_url: desktop, ios_url: mobile, android_url: mobile }] },
      ] },
    });
  }

  private async notify(ticket: WorkOrder, openId: string, uuid: string) {
    const task = activeTask(ticket);
    if (!task) throw new BadGatewayException('未找到待接单任务。');
    const result = await callLarkJson({ operation: 'im.message.create.workOrders' }, (client) =>
      client.im.message.create({
        params: { receive_id_type: 'open_id' },
        data: {
          receive_id: openId, msg_type: 'interactive', uuid,
          content: this.assignmentContent(ticket, task),
        },
      }));
    if (!result.data?.message_id) throw new BadGatewayException('飞书派单通知待确认。');
    return result.data.message_id;
  }

  async upload(files: UploadedPhoto[]): Promise<StoredPhoto[]> {
    const photos: StoredPhoto[] = [];
    for (const file of files) {
      const id = randomUUID();
      // Multer supplies browser multipart filenames as Latin-1. Decode UTF-8 when valid.
      let filename = file.originalname;
      try { filename = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.from(filename, 'latin1')); }
      catch { /* Keep a filename that is already decoded or sent in Latin-1. */ }
      const name = Array.from(filename.split(/[\\/]/).at(-1) || '照片').slice(0, 120).join('');
      let token: string = id;
      if (demoMode()) this.images.set(id, file.buffer);
      else {
        const response = await callLarkJson({
          operation: 'drive.media.uploadAll.workOrders',
          requiredScopes: ['docs:document.media:upload'],
        }, async (client) => {
          const data = await client.drive.media.uploadAll({
            data: { file_name: name, parent_type: 'bitable_file', parent_node: BASE_TOKEN, size: file.size, file: file.buffer },
          });
          return { code: data?.file_token ? 0 : undefined, data };
        });
        if (!response.data?.file_token) throw new BadGatewayException('照片上传失败，请重试。');
        token = response.data.file_token;
      }
      photos.push({ id, token, name, mime: file.mimetype });
    }
    return photos;
  }

  async download<T>(photo: StoredPhoto, consume: (data: Buffer | NodeJS.ReadableStream) => Promise<T>) {
    if (demoMode()) {
      const body = this.images.get(photo.token);
      if (!body) throw new BadGatewayException('演示照片不可用。');
      return consume(body);
    }
    return callLarkFile({ operation: 'drive.media.download.workOrders' }, (client) =>
      client.drive.media.download({ path: { file_token: photo.token } }),
    (file) => consume(file.getReadableStream()));
  }
}
