import { Badge } from '@client/src/delivery/legacy/components/ui/badge';
import {
  getTicketStatusLabel,
  type DeliveryNode,
  TICKET_TYPE_LABELS,
  TICKET_PRIORITY_LABELS,
  type TicketStatus,
  type TicketType,
  type TicketPriority,
} from '@shared/delivery-source/api.interface';

const STATUS_TONE: Record<TicketStatus, string> = {
  pending_project: 'bg-amber-100 text-amber-700',
  pending_subsystem: 'bg-blue-100 text-blue-700',
  pending_debug_approval: 'bg-amber-100 text-amber-800',
  pending_debugging: 'bg-blue-100 text-blue-700',
  pending_internal_acceptance: 'bg-amber-100 text-amber-700',
  completed: 'bg-emerald-100 text-emerald-700',
  pending_customer_acceptance: 'bg-amber-100 text-amber-700',
  pending_construction: 'bg-blue-100 text-blue-700',
  pending_dispatch: 'bg-amber-100 text-amber-700',
  pending_accept: 'bg-amber-100 text-amber-700',
  accepted: 'bg-blue-100 text-blue-700',
  appointed: 'bg-blue-100 text-blue-700',
  in_progress: 'bg-blue-100 text-blue-700',
  pending_acceptance: 'bg-amber-100 text-amber-700',
  pending_follow_up: 'bg-amber-100 text-amber-700',
  pending_settle: 'bg-amber-100 text-amber-700',
  closed: 'bg-emerald-100 text-emerald-700',
  cancelled: 'bg-red-100 text-red-700',
};

export const TicketStatusBadge = ({
  status,
  ticketType,
  currentNode,
  displayStatus,
}: {
  status: TicketStatus | string;
  ticketType?: TicketType;
  currentNode?: DeliveryNode | null;
  displayStatus?: import('@shared/delivery-source/node-status').DeliveryTicketDisplayStatus;
}) => {
  const tone = STATUS_TONE[(displayStatus?.code ?? status) as TicketStatus] ?? 'bg-muted text-muted-foreground';
  return (
    <Badge variant="outline" className={`border-transparent font-normal ${tone}`}>
      {displayStatus?.label ?? getTicketStatusLabel(status, ticketType, currentNode)}
    </Badge>
  );
};

const TYPE_TONE: Record<TicketType, string> = {
  survey: 'bg-violet-100 text-violet-700',
  delivery: 'bg-indigo-100 text-indigo-700',
  aftersales: 'bg-sky-100 text-sky-700',
};

export const TicketTypeBadge = ({ type }: { type: TicketType | string }) => (
  <Badge
    variant="outline"
    className={`border-transparent font-normal ${TYPE_TONE[type as TicketType] ?? 'bg-muted text-muted-foreground'}`}
  >
    {TICKET_TYPE_LABELS[type as TicketType] ?? type}
  </Badge>
);

const PRIORITY_TONE: Record<TicketPriority, string> = {
  P1: 'bg-red-100 text-red-700',
  P2: 'bg-orange-100 text-orange-700',
  P3: 'bg-blue-100 text-blue-700',
  P4: 'bg-muted text-muted-foreground',
};

export const TicketPriorityBadge = ({ priority }: { priority: TicketPriority | string }) => (
  <Badge
    variant="outline"
    className={`border-transparent font-normal ${PRIORITY_TONE[priority as TicketPriority] ?? 'bg-muted text-muted-foreground'}`}
  >
    {TICKET_PRIORITY_LABELS[priority as TicketPriority] ?? priority}
  </Badge>
);
