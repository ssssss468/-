import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import DebuggingExecutionPanel from '@client/src/delivery/legacy/pages/m/components/DebuggingExecutionPanel';
import './preview.css';
const readOnly = new URLSearchParams(location.search).get('readonly') === '1';
const client = new QueryClient({ defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } } });
createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={client}>
    <MemoryRouter><main className="mx-auto max-w-lg p-4">
      <p>隔离页面验证，持久化为测试边界，无生产写入。</p>
      <DebuggingExecutionPanel ticketId="isolated-operator" readOnly={readOnly}/>
    </main></MemoryRouter>
  </QueryClientProvider>,
);
