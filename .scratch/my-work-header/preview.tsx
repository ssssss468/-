import {createRoot} from 'react-dom/client';
import {MemoryRouter,Routes,Route} from 'react-router-dom';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import MyWorkPage from '../../client/src/delivery/legacy/pages/m/MyWorkPage';
import './preview.css';
const view=new URLSearchParams(location.search).get('view')||'task';
const entry=view==='list'?'/delivery/m':'/delivery/m/work/fixture?category=debugging&task=debugging'+(view==='info'?'&view=info':'');
createRoot(document.getElementById('root')!).render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false,refetchOnWindowFocus:false}}})}><MemoryRouter initialEntries={[entry]}><Routes><Route path="/delivery/m" element={<MyWorkPage/>}/><Route path="/delivery/m/work/:id" element={<MyWorkPage/>}/></Routes></MemoryRouter></QueryClientProvider>);
