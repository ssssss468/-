import {useState} from 'react';
import {createRoot} from 'react-dom/client';
import {BrowserRouter} from 'react-router-dom';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import SubsystemsPage from '@client/src/delivery/legacy/pages/subsystems/SubsystemsPage';
import {GridAssociationCreate} from '@client/src/delivery/GridAssociationCreate';
import '@client/src/index.css';
import '@client/src/pages/service-center/service-center.css';
function Task(){
 const [done,setDone]=useState('');
 return done?<p role="status">{done}</p>:<GridAssociationCreate ticketId="fixture-order" revision={7} kind="subsystem" projectRecordId="recProject" onCancel={()=>setDone('已取消')} onCreated={result=>setDone(result.number??result.name)}/>;
}
createRoot(document.getElementById('root')!).render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}>
 <BrowserRouter><main className="service-workspace" style={{display:'block'}}>
 {location.pathname==='/task'?<Task/>:<SubsystemsPage/>}
 </main></BrowserRouter>
</QueryClientProvider>);
