import { createHmac, randomUUID } from 'node:crypto';
import type { StaffIdentity, WorkOrder } from './work-order.model';

type Person = { id: string; name: string };
export type ExternalDispatchChange = 'requested' | 'assigned' | 'reassigned' | 'cancelled' | 'completed';
export interface ExternalDispatch {
  id: string;
  version: number;
  status: 'awaiting_coordination' | 'assigned' | 'cancelled' | 'completed';
  requestedAt: string;
  requestedBy: Person;
  coordinator: Person;
  provider: Person | null;
  assignee: Person | null;
  assignedAt: string | null;
  cancelledAt: string | null;
  completedAt: string | null;
}
interface DispatchEvent {
  schemaVersion: 1;
  eventId: string;
  eventType: `external_dispatch.${ExternalDispatchChange}`;
  occurredAt: string;
  dispatch: ExternalDispatch;
  workOrder: { id: string; number: string; projectId: string; projectName: string };
  resolution: { cause: string; solution: string } | null;
}
export interface DispatchDelivery {
  event: DispatchEvent;
  attempts: number;
  retryAt?: number;
}

export const dispatchPerson = ({ id, name }: StaffIdentity): Person => ({ id, name });
export function recordExternalDispatch(ticket: WorkOrder, change: ExternalDispatchChange, at: string) {
  const dispatch = ticket.externalDispatch;
  if (!dispatch) return;
  dispatch.version += 1;
  (ticket.externalDeliveries ??= []).push({
    attempts: 0,
    event: {
      schemaVersion: 1, eventId: randomUUID(), eventType: 'external_dispatch.' + change as DispatchEvent['eventType'],
      occurredAt: at, dispatch: structuredClone(dispatch),
      workOrder: { id: ticket.id, number: ticket.number, projectId: ticket.projectId, projectName: ticket.projectName },
      resolution: change === 'completed' ? ticket.resolution ?? null : null,
    },
  });
}

export function externalEndpoint() {
  const url = process.env.AISERVICE_EXTERNAL_DISPATCH_WEBHOOK_URL?.trim();
  const secret = process.env.AISERVICE_EXTERNAL_DISPATCH_WEBHOOK_SECRET;
  if (!url || !secret || Buffer.byteLength(secret) < 32) return;
  try {
    const endpoint = new URL(url);
    if (endpoint.protocol === 'https:' && !endpoint.username && !endpoint.password && !endpoint.hash)
      return { endpoint, secret };
  } catch {
    return undefined;
  }
}

export async function sendExternalDispatch(event: DispatchEvent, target: NonNullable<ReturnType<typeof externalEndpoint>>) {
  const body = JSON.stringify(event);
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature = createHmac('sha256', target.secret).update(timestamp + '.' + body).digest('hex');
  const response = await fetch(target.endpoint, {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(5000), body,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'X-Aiservice-Event-Id': event.eventId,
      'X-Aiservice-Timestamp': timestamp,
      'X-Aiservice-Signature': 'sha256=' + signature,
    },
  });
  await response.body?.cancel();
  if (!response.ok) throw new Error('HTTP ' + response.status);
}
