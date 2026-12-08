import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type {
  AcceptanceRequest,
  CancelTicketRequest,
  ProjectConfirmRequest,
  RespondTicketRequest,
  ReviewRequest,
  SurveyConfirmRequest,
  TicketDetail,
} from '@shared/delivery-source/api.interface';
import {
  cancelTicket,
  confirmAcceptance,
  confirmProject,
  confirmSurvey,
  dispatchTicket,
  getTicket,
  readTicketError,
  respondTicket,
  reviewTicket,
  type DispatchTicketPayload,
} from '@client/src/delivery/legacy/api/ticket';

export const useTicketDetail = (id: string | undefined) =>
  useQuery<TicketDetail | null>({
    queryKey: ['ticket', id],
    queryFn: () => getTicket(id ?? ''),
    enabled: Boolean(id),
    retry: false,
  });

const useRefreshTicket = (id: string) => {
  const queryClient = useQueryClient();
  return () => {
    queryClient.invalidateQueries({ queryKey: ['ticket', id] });
    queryClient.invalidateQueries({ queryKey: ['tickets'] });
  };
};

export const useDispatchTicket = (id: string) => {
  const refresh = useRefreshTicket(id);
  return useMutation({
    mutationFn: (body: DispatchTicketPayload) => dispatchTicket(id, body),
    retry: false,
    onSuccess: () => {
      refresh();
      toast.success('派单已完成');
    },
    onError: (error: unknown) => toast.error(readTicketError(error, '派单失败')),
  });
};

export const useRespondTicket = (id: string) => {
  const refresh = useRefreshTicket(id);
  return useMutation({
    mutationFn: (body: RespondTicketRequest) => respondTicket(id, body),
    retry: false,
    onSuccess: () => {
      refresh();
      toast.success('响应记录已保存');
    },
    onError: (error: unknown) => toast.error(readTicketError(error, '保存响应记录失败')),
  });
};

export const useConfirmSurvey = (id: string) => {
  const refresh = useRefreshTicket(id);
  return useMutation({
    mutationFn: (body: SurveyConfirmRequest) => confirmSurvey(id, body),
    retry: false,
    onSuccess: () => {
      refresh();
      toast.success('勘察审核已提交');
    },
    onError: (error: unknown) => toast.error(readTicketError(error, '提交勘察审核失败')),
  });
};

export const useConfirmAcceptance = (id: string) => {
  const refresh = useRefreshTicket(id);
  return useMutation({
    mutationFn: (body: AcceptanceRequest) => confirmAcceptance(id, body),
    retry: false,
    onSuccess: () => {
      refresh();
      toast.success('验收确认已提交');
    },
    onError: (error: unknown) => toast.error(readTicketError(error, '提交验收确认失败')),
  });
};

export const useFollowUpReview = (id: string) => {
  const refresh = useRefreshTicket(id);
  return useMutation({
    mutationFn: (body: ReviewRequest) => reviewTicket(id, body),
    retry: false,
    onSuccess: () => {
      refresh();
      toast.success('回访结果已提交');
    },
    onError: (error: unknown) => toast.error(readTicketError(error, '提交回访结果失败')),
  });
};

export const useCreateProjectFromTicket = (id: string) => {
  const refresh = useRefreshTicket(id);
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: ProjectConfirmRequest) => confirmProject(id, body),
    retry: false,
    onSuccess: () => {
      refresh();
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      toast.success('项目档案已生成');
    },
    onError: (error: unknown) => toast.error(readTicketError(error, '生成项目档案失败')),
  });
};

export const useCancelTicket = (id: string) => {
  const refresh = useRefreshTicket(id);
  return useMutation({
    mutationFn: (body: CancelTicketRequest) => cancelTicket(id, body),
    retry: false,
    onSuccess: () => {
      refresh();
      toast.success('工单已作废');
    },
    onError: (error: unknown) => toast.error(readTicketError(error, '作废工单失败')),
  });
};
