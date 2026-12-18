import { useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { serviceCenter } from '@/api';
import type { ContractResponsibilityBatchQuery, ContractResponsibilityQuery } from '@shared/api.interface';

export function useResponsibilityContracts(query: ContractResponsibilityQuery, enabled: boolean) {
  const fresh = useRef(false);
  const result = useQuery({
    queryKey: ['responsibility-contracts', query],
    queryFn: () => {
      const refresh: boolean = fresh.current;
      fresh.current = false;
      return serviceCenter.responsibilityContracts({ ...query, refresh });
    },
    enabled,
    refetchInterval: (query) => {
      const state = query.state.data?.snapshotStatus;
      return state === 'refreshing' || state === 'preparing' ? 4000 : state === 'failed' ? 15000 : false;
    },
  });
  return { ...result, refresh: () => { fresh.current = true; return result.refetch(); } };
}

export function useResponsibilityBatches(query: ContractResponsibilityBatchQuery, enabled: boolean) {
  return useQuery({ queryKey: ['responsibility-contract-batches', query],
    queryFn: () => serviceCenter.responsibilityContractBatches(query), enabled });
}

export function useResponsibilityClause(id: string | undefined, projectId?: string) {
  return useQuery({ queryKey: ['responsibility-contract-original', id, projectId],
    queryFn: () => serviceCenter.responsibilityContractClause(id || '', { projectId }), enabled: Boolean(id) });
}
