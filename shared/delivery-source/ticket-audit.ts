import {
  DELIVERY_NODE_LABELS,
  getTicketStatusLabel,
  type DeliveryNode,
  type TicketType,
} from './api.interface';

export interface TicketAuditChange {
  field: string;
  before: string;
  after: string;
}

export interface TicketAuditContent {
  summary: string;
  changes: TicketAuditChange[];
}

export function buildTransitionChanges(
  before: { status?: string | null; currentNode?: string | null },
  after: { status?: string | null; currentNode?: string | null },
  ticketType?: TicketType | null,
): TicketAuditChange[] {
  const nextStatus = after.status !== undefined ? after.status : before.status;
  const nextNode = after.currentNode !== undefined ? after.currentNode : before.currentNode;
  const changes: TicketAuditChange[] = [];
  const statusText = (status: string | null | undefined, node: string | null | undefined): string =>
    status
      ? getTicketStatusLabel(
          status,
          ticketType ?? undefined,
          (node ?? null) as DeliveryNode | null,
        )
      : '未开始';
  const nodeText = (node: string | null | undefined): string =>
    node ? (DELIVERY_NODE_LABELS[node as DeliveryNode] ?? node) : '未开始';
  if ((before.status ?? '') !== (nextStatus ?? ''))
    changes.push({
      field: '工单状态',
      before: statusText(before.status, before.currentNode),
      after: statusText(nextStatus, nextNode),
    });
  if ((before.currentNode ?? '') !== (nextNode ?? ''))
    changes.push({
      field: '当前节点',
      before: nodeText(before.currentNode),
      after: nodeText(nextNode),
    });
  return changes;
}

export function buildTicketAudit(summary: string, changes: TicketAuditChange[]): string {
  return JSON.stringify({ summary, changes } satisfies TicketAuditContent);
}

export function readTicketAudit(content: string | null | undefined): TicketAuditContent | null {
  const raw = content?.trim();
  if (!raw || !raw.startsWith('{')) return null;
  try {
    const parsed = JSON.parse(raw) as { summary?: unknown; changes?: unknown };
    if (typeof parsed.summary !== 'string') return null;
    const changes: TicketAuditChange[] = Array.isArray(parsed.changes)
      ? parsed.changes.flatMap((item: unknown) => {
          if (!item || typeof item !== 'object') return [];
          const row = item as Record<string, unknown>;
          if (typeof row.field !== 'string') return [];
          return [{
            field: row.field,
            before: row.before === null || row.before === undefined ? '' : String(row.before),
            after: row.after === null || row.after === undefined ? '' : String(row.after),
          }];
        })
      : [];
    return { summary: parsed.summary, changes };
  } catch {
    return null;
  }
}
