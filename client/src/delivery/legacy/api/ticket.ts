import { axiosForBackend } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import { getErrorMessage } from '@client/src/delivery/legacy/utils/api-error';
import type {
  AcceptanceRequest,
  CancelTicketRequest,
  CreateAftersalesTicketRequest,
  CreateDeliveryTicketRequest,
  CreateSurveyTicketRequest,
  DispatchTicketRequest,
  PageResponse,
  ProjectConfirmRequest,
  RespondTicketRequest,
  ReviewRequest,
  SurveyConfirmRequest,
  TicketDetail,
  TicketItem,
  TicketListParams,
  WorkbenchStats,
} from '@shared/delivery-source/api.interface';

const FORBIDDEN_MESSAGE = '当前账号无权操作该工单，请联系管理员';

const ensureAllowed = (status: number): void => {
  if (status === 403) {
    throw new Error(FORBIDDEN_MESSAGE);
  }
};

export const readTicketError = (error: unknown, fallback: string): string => {
  const backendMessage = getErrorMessage(error, '');
  if (backendMessage) return backendMessage;
  if (error instanceof Error && error.message) return error.message;
  return fallback;
};

export const listTickets = async (
  params: TicketListParams,
): Promise<PageResponse<TicketItem>> => {
  const response = await axiosForBackend.get('/api/delivery-migrated/tickets', { params });
  ensureAllowed(response.status);
  return response.data;
};

export const getTicket = async (id: string): Promise<TicketDetail | null> => {
  const response = await axiosForBackend.get(`/api/delivery-migrated/tickets/${id}`);
  ensureAllowed(response.status);
  return response.data;
};

export const getWorkbenchStats = async (): Promise<WorkbenchStats> => {
  const response = await axiosForBackend.get('/api/delivery-migrated/tickets/workbench/stats');
  ensureAllowed(response.status);
  return response.data;
};

const postTicketAction = async (url: string, body: object): Promise<void> => {
  const response = await axiosForBackend.post(url, body);
  ensureAllowed(response.status);
};

/**
 * 建单时可附带已选联系人，契约尚未收敛前在本地补声明。
 */
export type CreateAftersalesTicketPayload = CreateAftersalesTicketRequest & {
  contactId?: string;
};

/**
 * 派单时可同时指定协办人员，契约尚未收敛前在本地补声明。
 */
export type DispatchTicketPayload = DispatchTicketRequest & {
  assistantStaffIds?: string[];
};

export const createSurveyTicket = async (
  body: CreateSurveyTicketRequest,
): Promise<void> => postTicketAction('/api/delivery-migrated/tickets/survey', body);

export const createDeliveryTicket = async (
  body: CreateDeliveryTicketRequest,
): Promise<void> => postTicketAction('/api/delivery-migrated/tickets/delivery', body);

export const createAftersalesTicket = async (
  body: CreateAftersalesTicketPayload,
): Promise<void> => postTicketAction('/api/delivery-migrated/tickets/aftersales', body);

export const dispatchTicket = async (
  id: string,
  body: DispatchTicketPayload,
): Promise<void> => postTicketAction(`/api/delivery-migrated/tickets/${id}/dispatch`, body);

export const respondTicket = async (
  id: string,
  body: RespondTicketRequest,
): Promise<void> => postTicketAction(`/api/delivery-migrated/tickets/${id}/respond`, body);

export const confirmSurvey = async (
  id: string,
  body: SurveyConfirmRequest,
): Promise<void> => postTicketAction(`/api/delivery-migrated/tickets/${id}/survey/confirm`, body);

export const confirmAcceptance = async (
  id: string,
  body: AcceptanceRequest,
): Promise<void> => postTicketAction(`/api/delivery-migrated/tickets/${id}/acceptance`, body);

export const confirmProject = async (
  id: string,
  body: ProjectConfirmRequest,
): Promise<void> => postTicketAction(`/api/delivery-migrated/tickets/${id}/project`, body);

export const reviewTicket = async (
  id: string,
  body: ReviewRequest,
): Promise<void> => postTicketAction(`/api/delivery-migrated/tickets/${id}/review`, body);

export const cancelTicket = async (
  id: string,
  body: CancelTicketRequest,
): Promise<void> => postTicketAction(`/api/delivery-migrated/tickets/${id}/cancel`, body);
