import {createRoot} from 'react-dom/client';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import Construction from '../../client/src/delivery/legacy/pages/ticket-detail/ConstructionExecutionPanel';
import './preview.css';
import '../../client/src/delivery/legacy/pages/m/mobile.css';
const view=new URLSearchParams(location.search).get('view')||'h5';
createRoot(document.getElementById('root')!).render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false,refetchOnWindowFocus:false}}})}>
<main className="delivery-mobile mx-auto max-w-3xl space-y-3 p-3"><h1>施工全局操作隔离验证 · {view}</h1><Construction ticket={{id:'construction-test',ticketType:'delivery',needConstruction:true,currentNode:'construction',status:'in_progress'} as any} readOnly={view==='pc'||view==='review'} reviewAccess={view==='review'}/></main>
</QueryClientProvider>);
