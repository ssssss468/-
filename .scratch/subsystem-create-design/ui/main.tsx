import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import SubsystemsPage from '@client/src/delivery/legacy/pages/subsystems/SubsystemsPage';
import SubsystemParkCodeList from '@client/src/delivery/SubsystemParkCodeList';
import DebuggingExecutionPanel from '@client/src/delivery/legacy/pages/m/components/DebuggingExecutionPanel';
import './style.css';

function Linked() {
  const query = useQuery({ queryKey: ['linked'], queryFn: async () => (await fetch('/__linked')).json() });
  return <main className="mx-auto max-w-2xl space-y-4 p-5">
    <h1>关联子系统资料</h1>
    <SubsystemParkCodeList items={query.data ?? []} />
  </main>;
}
createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <BrowserRouter>{location.pathname === '/linked' ? <Linked /> : location.pathname === '/debug' ?
      <main className="mx-auto max-w-xl p-4"><DebuggingExecutionPanel ticketId={'fixture'+(new URLSearchParams(location.search).get('category') ?? '0')} /></main> : <SubsystemsPage />}</BrowserRouter>
  </QueryClientProvider>,
);
