import { BadGatewayException, ServiceUnavailableException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { callLarkJson, LarkOpenApiException } from '../../common/lark-openapi';
import { activeTask, appointment, demoMode, type WorkOrder } from './work-order.model';

export function markVisitCalendar(ticket: WorkOrder) {
  if (!demoMode()) {
    ticket.calendar ??= { requestId: randomUUID(), pending: true };
    ticket.calendar.pending = true;
  }
}

const toTime = (value: string) => ({ timestamp: String(Math.floor(Date.parse(value) / 1000)), timezone: 'Asia/Shanghai' });

export async function syncVisitCalendar(ticket: WorkOrder, persist: () => Promise<void>) {
  const state = ticket.calendar;
  if (!state?.pending) return;
  const slot = ticket.visit && !ticket.visit.confirmed ? undefined : appointment(ticket);
  const ownerId = activeTask(ticket)?.assignee.openId;
  if (!slot && !state.calendarId) {
    delete ticket.calendar;
    await persist();
    return;
  }
  const configured = process.env.AISERVICE_WORK_CALENDAR_ID?.trim();
  if (!state.calendarId && !configured) throw new ServiceUnavailableException('上门日历尚未配置。');
  if (!state.calendarId && configured) {
    state.calendarId = configured;
    await persist();
  }
  const calendarId = state.calendarId;
  if (!calendarId) throw new BadGatewayException('无法确定上门日历。');
  if (!state.eventId) {
    // A concurrent cancellation may arrive after creation succeeded but before Base saved the event ID.
    const creation = state.creation ?? slot;
    if (creation) {
      if (!state.creation) {
        state.creation = creation;
        await persist();
      }
      const base = process.env.AISERVICE_EMPLOYEE_URL?.replace(/\/+$/, '');
      const description = base ? '处理工单：' + base + '/my-work-orders/' + encodeURIComponent(ticket.id) : '工单号：' + ticket.number;
      const created = await callLarkJson({ operation: 'calendar.event.create.workOrders' }, (client) =>
        client.calendar.calendarEvent.create({
          path: { calendar_id: calendarId }, params: { idempotency_key: state.requestId },
          data: {
            summary: '上门服务｜' + ticket.projectName + '｜' + ticket.number,
            description, start_time: toTime(creation.start), end_time: toTime(creation.end),
            visibility: 'private', free_busy_status: 'busy', vchat: { vc_type: 'no_meeting' },
            reminders: [{ minutes: 15 }],
          },
        }));
      if (!created.data?.event?.event_id) throw new BadGatewayException('飞书未返回日程 ID。');
      state.eventId = created.data.event.event_id;
      await persist();
    }
  }
  if (state.eventId) {
    const path = { calendar_id: calendarId, event_id: state.eventId };
    if (!slot) {
      try {
        await callLarkJson({ operation: 'calendar.event.delete.workOrders' }, (client) =>
          client.calendar.calendarEvent.delete({ path, params: { need_notification: 'true' } }));
      } catch (error) {
        if (!(error instanceof LarkOpenApiException && [193001, 193003].includes(error.larkCode ?? -1))) throw error;
      }
    } else if (ownerId) {
      const current = await callLarkJson({ operation: 'calendar.event.get.workOrders' }, (client) =>
        client.calendar.calendarEvent.get({ path }));
      if (!current.data?.event) throw new BadGatewayException('无法核对飞书日程。');
      const start = toTime(slot.start);
      const end = toTime(slot.end);
      if (current.data.event.start_time.timestamp !== start.timestamp || current.data.event.end_time.timestamp !== end.timestamp) {
        await callLarkJson({ operation: 'calendar.event.patch.workOrders' }, (client) =>
          client.calendar.calendarEvent.patch({ path, data: {
            start_time: start, end_time: end, need_notification: state.applied?.openId === ownerId,
          } }));
      }
      const params = { user_id_type: 'open_id' as const };
      const listed = await callLarkJson({ operation: 'calendar.attendee.list.workOrders' }, (client) =>
        client.calendar.calendarEventAttendee.list({ path, params: { ...params, page_size: 50 } }));
      if (!listed.data || listed.data.has_more) throw new BadGatewayException('无法核对飞书日程参与人。');
      const people = (listed.data.items ?? []).filter((person) => person.type === 'user' && !person.is_organizer && person.rsvp_status !== 'removed');
      if (!people.some((person) => person.user_id === ownerId)) {
        await callLarkJson({ operation: 'calendar.attendee.create.workOrders' }, (client) =>
          client.calendar.calendarEventAttendee.create({ path, params,
            data: { attendees: [{ type: 'user', user_id: ownerId }], need_notification: true },
          }));
      }
      const removed = people.flatMap((person) => person.user_id !== ownerId && person.attendee_id ? [person.attendee_id] : []);
      if (removed.length) {
        await callLarkJson({ operation: 'calendar.attendee.delete.workOrders' }, (client) =>
          client.calendar.calendarEventAttendee.batchDelete({ path, params,
            data: { attendee_ids: removed, need_notification: true },
          }));
      }
      state.applied = { ...slot, openId: ownerId };
    }
  }
  if (slot) state.pending = false;
  else delete ticket.calendar;
  await persist();
}
