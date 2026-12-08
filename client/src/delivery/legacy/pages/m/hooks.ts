import { axiosForBackend as http } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import { useCallback, useEffect, useState } from 'react';
import {
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { toast } from 'sonner';
import type { Staff } from '@shared/delivery-source/api.interface';
import { listStaffs } from './api';
import { readErrorMessage } from './utils';

const STAFF_STORAGE_KEY = 'ai-service.h5.staff-id';
const EMPTY_STAFFS: Staff[] = [];

export const useCurrentStaff = () => {
  const query = useQuery({
    queryKey: ['m-staffs'],
    queryFn: listStaffs,
    retry: false,
    staleTime: 60_000,
  });
  const [staffId, setStaffId] = useState<string>(
    () => sessionStorage.getItem(STAFF_STORAGE_KEY) ?? '',
  );
  const identity=useQuery({queryKey:['m-login-identity'],queryFn:async()=>(await http.get<{staffId:string|null}>('/api/delivery-migrated/briefing/identity')).data,retry:false});
  const staffs: Staff[] = (query.data ?? EMPTY_STAFFS).filter(person=>person.id===identity.data?.staffId);

  useEffect(() => {
    if (staffs.length === 0) {if(staffId)setStaffId('');return;}
    if (staffId && staffs.some((staff: Staff) => staff.id === staffId)) {
      return;
    }
    const fallbackId = staffs[0].id;
    setStaffId(fallbackId);
    sessionStorage.setItem(STAFF_STORAGE_KEY, fallbackId);
  }, [staffs, staffId]);

  const selectStaff = useCallback((id: string) => {
    setStaffId(id);
    sessionStorage.setItem(STAFF_STORAGE_KEY, id);
  }, []);

  const staff = staffs.find((item: Staff) => item.id === staffId) ?? null;

  return {
    staffs,
    staff,
    staffId,
    selectStaff,
    isLoading: query.isLoading||identity.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  };
};

export const useTicketAction = <TBody,>(
  ticketId: string,
  submit: (id: string, body: TBody, staffId: string) => Promise<void>,
  staffId: string,
  successMessage: string,
  onDone: () => void,
) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (body: TBody) => submit(ticketId, body, staffId),
    retry: false,
    onSuccess: () => {
      toast.success(successMessage);
      void queryClient.invalidateQueries({ queryKey: ['m-ticket', ticketId] });
      void queryClient.invalidateQueries({ queryKey: ['m-tickets'] });
      onDone();
    },
    onError: (error: unknown) => {
      toast.error(readErrorMessage(error));
    },
  });
};
