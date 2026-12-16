import React from 'react';
import {createRoot} from 'react-dom/client';
import {BrowserRouter, Route, Routes} from 'react-router-dom';
import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import LicensePage from '../../../client/src/delivery/legacy/pages/licenses/LicensePage';
import WorkInfoDetails from '../../../client/src/delivery/legacy/pages/m/components/WorkInfoDetails';
import DeliveryFieldsPanel from '../../../client/src/delivery/legacy/pages/ticket-detail/DeliveryFieldsPanel';
import ProviderAssignmentPage from '../../../client/src/delivery/ProviderAssignmentPage';
import './preview.css';
const info: any = {
  subsystems: ['主子系统', '第二子系统'],
  subsystemDetails: location.search.includes('legacy') ? undefined : [
    {id: 'recMain', name: '主子系统', parkcode: 'MAIN-01', sourceParkcode: null, systemSoftware: 'ACMS'},
    {id: 'recSecond', name: '第二子系统', parkcode: null, sourceParkcode: 'SOURCE-02', systemSoftware: '智泊云'},
  ], records: [],
};
const work: any = {ticketNo: 'SC-UI-TEST', createdAt: '2026-12-16T08:00:00Z',
  projectName: '隔离回填验收项目', serviceAddress: '测试地址', info,
  context: {title: '隔离工单', status: 'pending_debugging', currentNode: 'debugging'}};
const client = new QueryClient({defaultOptions: {queries: {retry: false, refetchOnWindowFocus: false}}});
function Other() { return location.search.includes('mobile') || location.search.includes('legacy')
  ? <main className="mx-auto max-w-xl p-3"><WorkInfoDetails work={work} /></main> : <LicensePage/>; }
createRoot(document.getElementById('root')!).render(<QueryClientProvider client={client}><BrowserRouter><Routes>
  <Route path="/pc" element={<main className="mx-auto max-w-4xl p-5"><DeliveryFieldsPanel ticket={{id: 'pc-fixture', ticketType: 'delivery'} as any} /></main>} />
  <Route path="/provider/:id" element={<ProviderAssignmentPage/>} />
  <Route path="*" element={<Other/>} />
</Routes></BrowserRouter></QueryClientProvider>);
