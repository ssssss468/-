import type { ReactNode } from 'react';
import { Phone } from 'lucide-react';
import {
  TicketPriorityBadge,
  TicketStatusBadge,
  TicketTypeBadge,
} from '@client/src/delivery/legacy/components/ticket/badges';
import type { TicketDetail } from '@shared/delivery-source/api.interface';
import { formatDateTime } from '../utils';
import { UniversalLink } from '@lark-apaas/client-toolkit/components/UniversalLink';

const InfoRow = ({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) => (
  <div className="flex items-start gap-3 text-sm">
    <span className="w-16 shrink-0 text-muted-foreground">{label}</span>
    <div className="flex-1 break-words">{children}</div>
  </div>
);

export const TicketInfoCard = ({ ticket }: { ticket: TicketDetail }) => {
  const isDelivery = ticket.ticketType === 'delivery';
  const region = [ticket.province, ticket.city, ticket.district]
    .filter((item): item is string => Boolean(item))
    .join('');
  const address = isDelivery
    ? ticket.serviceAddress || '未填写地址'
    : ticket.serviceAddress || region || '未填写地址';
  const phone = ticket.contactPhone;

  return (
    <section className="rounded-xl border bg-background p-4 shadow-sm">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground">{ticket.ticketNo}</p>
          <h2 className="mt-1 break-words text-base font-semibold leading-6">
            {ticket.title || '未命名工单'}
          </h2>
        </div>
        <TicketPriorityBadge priority={ticket.priority} />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <TicketTypeBadge type={ticket.ticketType} />
        <TicketStatusBadge status={ticket.status} ticketType={ticket.ticketType} currentNode={ticket.currentNode} displayStatus={ticket.displayStatus} />
      </div>
      <div className="mt-4 space-y-3 border-t pt-4">
        <InfoRow label="项目">
          {ticket.projectName ?? ticket.customerName ?? '未关联项目'}
        </InfoRow>
        <InfoRow label="地址">{address}</InfoRow>
        <InfoRow label="联系人">
          <div className="flex flex-wrap items-center gap-2">
            <span>{ticket.contactName ?? '未填写'}</span>
            {phone ? (
              <UniversalLink
                to={`tel:${phone}`}
                className="inline-flex items-center gap-1 text-primary"
                aria-label={`拨打 ${ticket.contactName ?? ''} 的电话 ${phone}`}
              >
                <Phone className="h-3.5 w-3.5" />
                {phone}
              </UniversalLink>
            ) : null}
          </div>
        </InfoRow>
        <InfoRow label="预约时间">
          {formatDateTime(ticket.appointmentAt ?? ticket.expectAt)}
        </InfoRow>
        <InfoRow label="工单描述">
          <p className="whitespace-pre-wrap text-muted-foreground">
            {ticket.description ?? '无'}
          </p>
        </InfoRow>
      </div>
    </section>
  );
};
