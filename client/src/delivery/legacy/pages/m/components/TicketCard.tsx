import { Clock, MapPin } from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  TicketPriorityBadge,
  TicketStatusBadge,
  TicketTypeBadge,
} from '@client/src/delivery/legacy/components/ticket/badges';
import type { TicketItem } from '@shared/delivery-source/api.interface';
import { formatDateTime } from '../utils';

export const TicketCard = ({ ticket }: { ticket: TicketItem }) => (
  <Link
    to={`/delivery/m/tickets/${ticket.id}`}
    className="block rounded-xl border bg-background p-4 shadow-sm transition-colors active:bg-muted/60"
  >
    <div className="flex items-center justify-between gap-2">
      <span className="truncate text-xs text-muted-foreground">
        {ticket.ticketNo}
      </span>
      <TicketPriorityBadge priority={ticket.priority} />
    </div>
    <p className="mt-2 line-clamp-2 text-sm font-medium leading-5">
      {ticket.title || '未命名工单'}
    </p>
    <div className="mt-3 flex flex-wrap items-center gap-2">
      <TicketTypeBadge type={ticket.ticketType} />
      <TicketStatusBadge status={ticket.status} ticketType={ticket.ticketType} currentNode={ticket.currentNode} displayStatus={ticket.displayStatus} />
    </div>
    <div className="mt-3 space-y-1.5 text-xs text-muted-foreground">
      <p>创建时间：{formatDateTime(ticket.createdAt)}</p>
      <p className="flex items-start gap-1.5">
        <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <span className="break-words">
          {ticket.projectName ?? ticket.customerName ?? '未关联项目'}
        </span>
      </p>
      <p className="flex items-center gap-1.5">
        <Clock className="h-3.5 w-3.5 shrink-0" />
        <span>
          预约 {formatDateTime(ticket.appointmentAt ?? ticket.expectAt)}
        </span>
      </p>
    </div>
  </Link>
);
