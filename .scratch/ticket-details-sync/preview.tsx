import React from 'react';
import {createRoot} from 'react-dom/client';
import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {BrowserRouter, Route, Routes} from 'react-router-dom';
import ProviderAssignmentPage from '../../client/src/delivery/ProviderAssignmentPage';
import DeliveryFieldsPanel from '../../client/src/delivery/legacy/pages/ticket-detail/DeliveryFieldsPanel';
import './preview.css';
const client=new QueryClient({defaultOptions:{queries:{retry:false,refetchOnWindowFocus:false}}});
function Pc(){return <main className="mx-auto max-w-4xl p-6"><h1>PC工单信息</h1><DeliveryFieldsPanel ticket={{id:'fixture',ticketType:'delivery'} as any}/></main>}
createRoot(document.getElementById('root')!).render(<QueryClientProvider client={client}><BrowserRouter><Routes><Route path="/pc" element={<Pc/>}/><Route path="*" element={<ProviderAssignmentPage/>}/></Routes></BrowserRouter></QueryClientProvider>);
