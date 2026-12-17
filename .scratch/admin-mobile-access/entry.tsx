import React from 'react';
import {createRoot} from 'react-dom/client';
import {BrowserRouter,Routes,Route,useNavigate} from 'react-router-dom';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {Toaster} from 'sonner';
import MyWorkPage from '../../client/src/delivery/legacy/pages/m/MyWorkPage';
import MobileClientEntryPage from '../../client/src/delivery/MobileClientEntryPage';
import '../../client/src/index.css';
const cache=new QueryClient({defaultOptions:{queries:{retry:false}}});
(window as any).qaRefresh=()=>cache.invalidateQueries();
function App(){
 const navigate=useNavigate();(window as any).qaNavigate=navigate;
 return <Routes>
  <Route path="/delivery/m/start" element={<MobileClientEntryPage/>}/>
  <Route path="/delivery/m" element={<MyWorkPage/>}/>
  <Route path="/delivery/m/work/:id" element={<MyWorkPage/>}/>
 </Routes>;
}
createRoot(document.getElementById('root')!).render(<QueryClientProvider client={cache}><BrowserRouter><App/></BrowserRouter><Toaster/></QueryClientProvider>);
