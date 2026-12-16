import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import DebuggingExecutionPanel from '@client/src/delivery/legacy/pages/m/components/DebuggingExecutionPanel';
import './preview.css';
const readOnly = new URLSearchParams(location.search).get('readonly') === '1';
const client = new QueryClient({ defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } } });
window.addEventListener('readiness-fixture-change', () => { void client.invalidateQueries(); });
createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={client}>
    <MemoryRouter><main className="mx-auto max-w-lg p-4">
      <p>隔离页面验证，审批与持久化为测试边界，不代表生产审批或定位。</p>
      <DebuggingExecutionPanel ticketId="isolated-readiness" readOnly={readOnly}/>
    </main></MemoryRouter>
  </QueryClientProvider>,
);
