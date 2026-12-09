import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { toast } from 'sonner';
import type {
  CreateAftersalesTicketRequest,
  CreateDeliveryTicketRequest,
  CreateSurveyTicketRequest,
  PageResponse,
  TicketItem,
  TicketListParams,
} from '@shared/delivery-source/api.interface';
import {
  createAftersalesTicket,
  createDeliveryTicket,
  createSurveyTicket,
  listTickets,
  readTicketError,
} from '@client/src/delivery/legacy/api/ticket';

export const useTicketList = (params: TicketListParams) =>
  useQuery<PageResponse<TicketItem>>({
    queryKey: ['tickets', 'list', params],
    queryFn: () => listTickets(params),
    placeholderData: keepPreviousData,
    retry: false,
  });

export const useCreateSurveyTicket = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateSurveyTicketRequest) => createSurveyTicket(body),
    retry: false,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tickets'] });
      toast.success('勘察工单已创建');
    },
    onError: (error: unknown) => toast.error(readTicketError(error, '创建勘察工单失败')),
  });
};

export const useCreateDeliveryTicket = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateDeliveryTicketRequest) => createDeliveryTicket(body),
    retry: false,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tickets'] });
      toast.success('交付工单已创建');
    },
    onError: (error: unknown) => toast.error(readTicketError(error, '创建交付工单失败')),
  });
};

export const useCreateAftersalesTicket = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateAftersalesTicketRequest) => createAftersalesTicket(body),
    retry: false,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tickets'] });
      toast.success('售后工单已创建');
    },
    onError: (error: unknown) => toast.error(readTicketError(error, '创建售后工单失败')),
  });
};
