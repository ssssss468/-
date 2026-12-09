import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';

import {
  listContractOptions,
  listCustomerOptions,
  listGridOptions,
  listProjectOptions,
  listProviderOptions,
  listStaffOptions,
} from '@client/src/delivery/legacy/api/archive';

const OPTION_CACHE_STALE_TIME = 60_000;

export const useDebouncedValue = (value: string, delay = 300): string => {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);

  return debounced;
};

export const useCustomerOptions = () =>
  useQuery({
    queryKey: ['archive-options', 'customers'],
    queryFn: listCustomerOptions,
    staleTime: OPTION_CACHE_STALE_TIME,
    retry: false,
  });

export const useContractOptions = () =>
  useQuery({
    queryKey: ['archive-options', 'contracts'],
    queryFn: listContractOptions,
    staleTime: OPTION_CACHE_STALE_TIME,
    retry: false,
  });

export const useProjectOptions = () =>
  useQuery({
    queryKey: ['archive-options', 'projects'],
    queryFn: listProjectOptions,
    staleTime: OPTION_CACHE_STALE_TIME,
    retry: false,
  });

export const useGridOptions = () =>
  useQuery({
    queryKey: ['archive-options', 'grids'],
    queryFn: listGridOptions,
    staleTime: OPTION_CACHE_STALE_TIME,
    retry: false,
  });

export const useStaffOptions = () =>
  useQuery({
    queryKey: ['archive-options', 'staffs'],
    queryFn: listStaffOptions,
    staleTime: OPTION_CACHE_STALE_TIME,
    retry: false,
  });

export const useProviderOptions = () =>
  useQuery({
    queryKey: ['archive-options', 'providers'],
    queryFn: listProviderOptions,
    staleTime: OPTION_CACHE_STALE_TIME,
    retry: false,
  });
