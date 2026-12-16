import {createRoot} from 'react-dom/client';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {MemoryRouter} from 'react-router-dom';
import DebuggingExecutionPanel from '@client/src/delivery/legacy/pages/m/components/DebuggingExecutionPanel';
const readOnly=new URLSearchParams(location.search).has('readonly');
createRoot(document.getElementById('root')!).render(<QueryClientProvider client={new QueryClient()}>
  <MemoryRouter><DebuggingExecutionPanel ticketId="order-1" readOnly={readOnly}/></MemoryRouter>
</QueryClientProvider>);
