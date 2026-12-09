import { axiosForBackend } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import type {
  AcceptTicketRequest,
  CheckinRequest,
  CheckoutRequest,
  CompleteRequest,
  DispatchTicketRequest,
  FaultHandleRequest,
  InspectionSubmitRequest,
  PageResponse,
  ProcedureSubmitRequest,
  RespondTicketRequest,
  Staff,
  SurveySubmitRequest,
  TicketDetail,
  TicketItem,
} from '@shared/delivery-source/api.interface';

export const TICKET_PAGE_SIZE = 10;

export class PermissionError extends Error {
  constructor(message = '当前账号无权限执行该操作') {
    super(message);
    this.name = 'PermissionError';
  }
}

const STAFF_HEADER = 'X-Staff-Id';

const ensureAllowed = (status: number): void => {
  if (status === 403) throw new PermissionError();
};

const postAction = async (
  url: string,
  body: unknown,
  staffId: string,
): Promise<void> => {
  const response = await axiosForBackend.post(url, body, {
    headers: staffId ? { [STAFF_HEADER]: staffId } : undefined,
  });
  ensureAllowed(response.status);
};

export const listStaffs = async (): Promise<Staff[]> => {
  const response = await axiosForBackend.get('/api/delivery-migrated/archive/staffs');
  ensureAllowed(response.status);
  return response.data?.items ?? [];
};

export interface MyTicketQuery {
  handlerStaffId: string;
  status: string;
  page: number;
  pageSize: number;
}

export const listMyTickets = async (
  query: MyTicketQuery,
): Promise<PageResponse<TicketItem>> => {
  const response = await axiosForBackend.get('/api/delivery-migrated/tickets', {
    params: query,
  });
  ensureAllowed(response.status);
  return response.data;
};

export interface TicketPage {
  items: TicketItem[];
  page: number;
  hasMore: boolean;
}

export const fetchTicketPage = async (
  handlerStaffId: string,
  statuses: string[],
  page: number,
): Promise<TicketPage> => {
  const pages = await Promise.all(
    statuses.map((status: string) =>
      listMyTickets({
        handlerStaffId,
        status,
        page,
        pageSize: TICKET_PAGE_SIZE,
      }),
    ),
  );
  const merged = pages.flatMap((item) => item.items ?? []);
  const deduped = Array.from(
    new Map(merged.map((ticket: TicketItem) => [ticket.id, ticket])).values(),
  );
  deduped.sort((a: TicketItem, b: TicketItem) =>
    b.createdAt.localeCompare(a.createdAt),
  );
  const hasMore = pages.some(
    (item) => item.page * item.pageSize < item.total,
  );
  return { items: deduped, page, hasMore };
};

export const getTicketDetail = async (
  id: string,
): Promise<TicketDetail> => {
  const response = await axiosForBackend.get(`/api/delivery-migrated/tickets/${id}`);
  ensureAllowed(response.status);
  return response.data;
};

export const acceptTicket = (
  id: string,
  body: AcceptTicketRequest,
  staffId: string,
): Promise<void> =>
  postAction(`/api/delivery-migrated/tickets/${id}/accept`, body, staffId);

export const dispatchTicket = (
  id: string,
  body: DispatchTicketRequest,
  staffId: string,
): Promise<void> =>
  postAction(`/api/delivery-migrated/tickets/${id}/dispatch`, body, staffId);

export const respondTicket = (
  id: string,
  body: RespondTicketRequest,
  staffId: string,
): Promise<void> =>
  postAction(`/api/delivery-migrated/tickets/${id}/respond`, body, staffId);

export const checkinTicket = (
  id: string,
  body: CheckinRequest,
  staffId: string,
): Promise<void> =>
  postAction(`/api/delivery-migrated/tickets/${id}/checkin`, body, staffId);

export const submitProcedure = (
  id: string,
  body: ProcedureSubmitRequest,
  staffId: string,
): Promise<void> =>
  postAction(`/api/delivery-migrated/tickets/${id}/procedure`, body, staffId);

export const submitInspection = (
  id: string,
  body: InspectionSubmitRequest,
  staffId: string,
): Promise<void> =>
  postAction(`/api/delivery-migrated/tickets/${id}/inspection`, body, staffId);

export const checkoutTicket = (
  id: string,
  body: CheckoutRequest,
  staffId: string,
): Promise<void> =>
  postAction(`/api/delivery-migrated/tickets/${id}/checkout`, body, staffId);

export const submitSurvey = (
  id: string,
  body: SurveySubmitRequest,
  staffId: string,
): Promise<void> =>
  postAction(`/api/delivery-migrated/tickets/${id}/survey/submit`, body, staffId);

export const handleFault = (
  id: string,
  body: FaultHandleRequest,
  staffId: string,
): Promise<void> =>
  postAction(`/api/delivery-migrated/tickets/${id}/fault`, body, staffId);

export const completeTicket = (
  id: string,
  body: CompleteRequest,
  staffId: string,
): Promise<void> =>
  postAction(`/api/delivery-migrated/tickets/${id}/complete`, body, staffId);
