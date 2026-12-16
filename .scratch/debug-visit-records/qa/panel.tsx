import {createRoot} from 'react-dom/client';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {MemoryRouter,Routes,Route} from 'react-router-dom';
import Panel from '@client/src/delivery/legacy/pages/m/components/DebuggingExecutionPanel';
import Review from '@client/src/delivery/DebuggingReviewPage';
const mode=location.search.slice(1);
createRoot(document.getElementById('root')!).render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}><MemoryRouter initialEntries={['/review/order-1']}><Routes><Route path="/review/:id" element={mode==='review'?<Review/>:<Panel ticketId="order-1" readOnly={mode==='pc'}/>} /></Routes></MemoryRouter></QueryClientProvider>);
