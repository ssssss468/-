import React from 'react';
import {createRoot} from 'react-dom/client';
import {BrowserRouter,Route,Routes,useNavigate} from 'react-router-dom';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {Toaster} from 'sonner';
import MyWorkPage from '@client/src/delivery/legacy/pages/m/MyWorkPage';
import MTicketPage from '@client/src/delivery/legacy/pages/m/MTicketPage';
import DebuggingAcceptancePage from '@client/src/delivery/legacy/pages/m/DebuggingAcceptancePage';
import AcceptanceExecutionPanel from '@client/src/delivery/legacy/pages/m/components/AcceptanceExecutionPanel';
const cache=new QueryClient({defaultOptions:{queries:{retry:false}}});
(window as any).qaRefresh=()=>cache.invalidateQueries();
function App() {
  const navigate=useNavigate();
  (window as any).qaNavigate=navigate;
  return <Routes>
    <Route path="/delivery/m" element={<MyWorkPage/>}/>
    <Route path="/delivery/m/work/:id" element={<MyWorkPage/>}/>
    <Route path="/delivery/m/tickets/:id" element={<MTicketPage/>}/>
    <Route path="/customer/:id/:token" element={<DebuggingAcceptancePage/>}/>
    <Route path="/acceptance" element={<AcceptanceExecutionPanel ticketId="11111111-1111-4111-8111-111111111111"/>}/>
    <Route path="/manager" element={<AcceptanceExecutionPanel ticketId="11111111-1111-4111-8111-111111111111" managerView readOnly/>}/>
  </Routes>;
}
createRoot(document.getElementById('root')!).render(<QueryClientProvider client={cache}><BrowserRouter><App/></BrowserRouter><Toaster/></QueryClientProvider>);
