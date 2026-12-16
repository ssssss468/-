import {createRoot} from 'react-dom/client';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import Construction from '../../client/src/delivery/legacy/pages/ticket-detail/ConstructionExecutionPanel';
import '../debugging-global-checkout/preview.css';
import '../../client/src/delivery/legacy/pages/m/mobile.css';
createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}>
    <main className="delivery-mobile mx-auto max-w-md space-y-3 p-3">
      <h1>施工过程清单隔离验证</h1>
      <Construction ticket={{id:'construction-test',currentNode:'construction',status:'in_progress'} as any}
        readOnly={new URLSearchParams(location.search).has('readonly')}/>
    </main>
  </QueryClientProvider>,
);
