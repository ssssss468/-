import { Loader2 } from 'lucide-react';
import { useIsFetching, useIsMutating, type Query } from '@tanstack/react-query';
import { useLocation } from 'react-router-dom';

const H5_ROUTE = /^\/delivery\/(m(?:\/|$)|construction-acceptance\/|construction-review\/|debugging-review\/|associate\/|debugging-assist|debugging-transfer|debugging-briefing)/;

export default function H5LoadingIndicator() {
  const location = useLocation();
  const mutations = useIsMutating();
  const initialFetches = useIsFetching({
    predicate: (query: Query) =>
      query.state.fetchStatus === 'fetching' && query.state.data === undefined,
  });
  if (!H5_ROUTE.test(location.pathname) || (mutations === 0 && initialFetches === 0)) {
    return null;
  }
  return (
    <div className="h5-loading-indicator" role="status" aria-live="polite">
      <Loader2 className="size-4 animate-spin" aria-hidden="true" />
      <span>加载中…</span>
    </div>
  );
}
