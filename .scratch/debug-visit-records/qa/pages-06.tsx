import {createRoot} from 'react-dom/client';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {BrowserRouter,Routes,Route,useLocation} from 'react-router-dom';

import Work from '@client/src/delivery/legacy/pages/m/MyWorkPage';
import Legacy from '@client/src/delivery/legacy/pages/m/MTicketPage';
import Detail from '@client/src/delivery/legacy/pages/ticket-detail/TicketDetailPage';
import Review from '@client/src/delivery/DebuggingReviewPage';
function Pages(){const path=useLocation();return <div data-entry={path.pathname}><Routes>
<Route path="/delivery/m/work/:id" element={<Work/>}/><Route path="/delivery/m" element={<Work/>}/><Route path="/delivery/m/tickets/:id" element={<Legacy/>}/><Route path="/delivery/tickets/:id" element={<Detail/>}/><Route path="/delivery/debugging-review/:id" element={<Review/>}/></Routes></div>;}
createRoot(document.getElementById('root')!).render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}><BrowserRouter><Pages/></BrowserRouter></QueryClientProvider>);

