import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import DeliveryProviderTransferFields from '@/delivery/legacy/pages/ticket-detail/DeliveryProviderTransferFields';
import type { DeliveryFieldDocument } from '@shared/delivery-source/api.interface';
import './preview.css';
const mode = new URLSearchParams(location.search).get('mode');
const document = {
  ticketId: 'fixture', revision: 7, needConstruction: mode !== 'none', debugMode: 'onsite',
  providerStaffNames: { constructionStaffName: '', debugStaffName: '原调试人员', assistDebugStaffName: '' },
  constructionTransferState: { canTransfer: mode !== 'blocked', reason: mode === 'blocked' ? '当前不在施工节点' : '' },
} as DeliveryFieldDocument;
createRoot(window.document.getElementById('root')!).render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <main className="m-4 rounded-lg border p-5">
      <h1 className="mb-5 text-sm font-semibold">服务商信息</h1>
      <DeliveryProviderTransferFields document={document} refresh={async () => { (window as any).refreshed++; }} />
    </main>
  </QueryClientProvider>,
);
