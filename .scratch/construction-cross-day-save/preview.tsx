import {createRoot} from 'react-dom/client';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import Construction from '../../client/src/delivery/legacy/pages/ticket-detail/ConstructionExecutionPanel';
import {DeliveryExecutionSnapshot} from '../../client/src/delivery/legacy/pages/ticket-detail/DeliveryExecutionSnapshot';
import '../debugging-global-checkout/preview.css';
import '../../client/src/delivery/legacy/pages/m/mobile.css';
const view=new URLSearchParams(location.search).get('view')||'h5';
const ticket={id:'construction-test',ticketType:'delivery',needConstruction:true,currentNode:'construction',status:'in_progress'} as any;
createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}>
    <main className="delivery-mobile mx-auto max-w-xl space-y-3 p-3">
      <h1>施工跨天暂存隔离验证 · {view}</h1>
      {view==='pc'?<DeliveryExecutionSnapshot ticket={ticket}/>:<Construction ticket={ticket}
        readOnly={view==='review'} reviewAccess={view==='review'}/>}
    </main>
  </QueryClientProvider>,
);
