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
