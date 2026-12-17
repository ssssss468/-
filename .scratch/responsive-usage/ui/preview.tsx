import {createRoot} from 'react-dom/client';
import {useState} from 'react';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {MemoryRouter,Routes,Route} from 'react-router-dom';
import ServiceCenterApp from '@client/src/pages/service-center/ServiceCenterApp';
import MyWorkPage from '@client/src/delivery/legacy/pages/m/MyWorkPage';
import DebuggingAssistAssignmentPage from '@client/src/delivery/DebuggingAssistAssignmentPage';
import {Dialog,DialogContent,DialogTitle,DialogDescription} from '@/components/ui/dialog';
import {Button} from '@/components/ui/button';
import './preview.css';
function Example(){
 const [open,setOpen]=useState(false);
 return <section className="business-page"><div className="page-heading"><h1>项目档案</h1><div className="heading-actions"><Button onClick={()=>setOpen(true)}>新建项目</Button></div></div>
 <p>隔离框架与共享组件验证</p>
 <Dialog open={open} onOpenChange={setOpen}><DialogContent><DialogTitle>新建项目</DialogTitle><DialogDescription>隔离表单，用于验证滚动和关闭。</DialogDescription>
 {Array.from({length:18},(_,i)=><label key={i}>资料项{i+1}<input aria-label={'资料项'+(i+1)} className="block w-full border" defaultValue={'测试'+i}/></label>)}
 <Button onClick={()=>setOpen(false)}>保存并关闭</Button></DialogContent></Dialog></section>;
}
createRoot(document.getElementById('root')!).render(<QueryClientProvider client={new QueryClient()}>
 <MemoryRouter initialEntries={[location.search.includes('worklist')?'/delivery/m':location.search.includes('assist')?'/delivery/debugging-assist/fixture-work/r1':'/projects']}><Routes>
 <Route path="/delivery/debugging-assist/:id/:requestId" element={<DebuggingAssistAssignmentPage/>}/>
 <Route path="/delivery/m" element={<MyWorkPage/>}/>
 <Route element={<ServiceCenterApp/>}>
 <Route path="/projects" element={<Example/>}/><Route path="/permissions" element={<Example/>}/><Route path="/directory/contacts" element={<Example/>}/>
 </Route></Routes></MemoryRouter>
</QueryClientProvider>);
