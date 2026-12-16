import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useQuery } from '@tanstack/react-query';
import DebuggingExecutionPanel from '../../client/src/delivery/legacy/pages/m/components/DebuggingExecutionPanel';
import ProviderAssignmentDetails from '../../client/src/delivery/ProviderAssignmentDetails';
import WorkInfoDetails from '../../client/src/delivery/legacy/pages/m/components/WorkInfoDetails';
import { debugModeLabel } from '@shared/delivery-source/debug-mode';
import { deliveryFieldValuesSchema } from '@shared/delivery-source/delivery-fields';
import { axiosForBackend as http } from './preview-boundaries';
import '../debugging-global-checkout/preview.css';
import '../../client/src/delivery/legacy/pages/m/mobile.css';

function Preview() {
  const query = useQuery({queryKey:['preview-details'], queryFn: async () => (await http.get('/api/fixture/full')).data});
  if (!query.data) return <p>正在读取隔离工单…</p>;
  const doc = query.data;
  const full = {...doc.fields, values:deliveryFieldValuesSchema.parse(doc.fields.values)};
  return <main className="delivery-mobile mx-auto max-w-md space-y-4 p-3">
    <h1>调试要求合并隔离验证</h1>
    <p>真实React面板和真实服务，隔离持久化及外部附件，无生产写入。</p>
    <details data-testid="provider"><summary>服务商确认整单</summary>
      <ProviderAssignmentDetails data={{ticketNo:'ISOLATED',title:'隔离测试',createdAt:'2026-12-16T00:00:00Z',
        salesName:'测试销售',people:[],document:full} as any}/>
    </details>
    <details data-testid="work"><summary>H5整单详情</summary>
      <WorkInfoDetails work={{ticketNo:'ISOLATED',projectName:'隔离项目',serviceAddress:'隔离地址',
        info:{debugRequirement:debugModeLabel(full.debugMode),acceptanceRequirement:'线上验收',records:[]} as any,
        context:{title:'隔离工单',status:doc.status,currentNode:doc.currentNode}}}/>
    </details>
    <DebuggingExecutionPanel ticketId="order-1" readOnly={location.search.includes('readonly')}/>
  </main>;
}
createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}><Preview/></QueryClientProvider>,
);
