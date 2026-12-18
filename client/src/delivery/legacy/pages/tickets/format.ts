import dayjs from 'dayjs';
import type { TicketStatus, TicketType } from '@shared/delivery-source/api.interface';

export const formatDateTime = (value?: string | null): string =>
  value ? dayjs(value).format('YYYY-MM-DD HH:mm') : '—';

export const formatDate = (value?: string | null): string =>
  value ? dayjs(value).format('YYYY-MM-DD') : '—';

const SURVEY_STATUSES: TicketStatus[] = [
  'pending_dispatch',
  'pending_accept',
  'accepted',
  'appointed',
  'in_progress',
  'pending_acceptance',
  'closed',
  'cancelled',
];

const DELIVERY_STATUSES: TicketStatus[] = [
  'pending_project',
  'pending_dispatch',
  'pending_construction',
  'in_progress',
  'pending_subsystem',
  'pending_debug_approval',
  'pending_debugging',
  'pending_customer_acceptance',
  'pending_internal_acceptance',
  'pending_acceptance',
  'completed',
];

const AFTERSALES_STATUSES: TicketStatus[] = [
  'pending_dispatch',
  'pending_accept',
  'accepted',
  'appointed',
  'in_progress',
  'pending_acceptance',
  'pending_follow_up',
  'pending_settle',
  'closed',
  'cancelled',
];

export const TICKET_TYPE_STATUSES: Record<TicketType, TicketStatus[]> = {
  survey: SURVEY_STATUSES,
  delivery: DELIVERY_STATUSES,
  aftersales: AFTERSALES_STATUSES,
};
