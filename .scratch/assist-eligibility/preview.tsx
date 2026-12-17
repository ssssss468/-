import React from 'react';
import {createRoot} from 'react-dom/client';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import DeliveryProviderTransferFields from '../../client/src/delivery/legacy/pages/ticket-detail/DeliveryProviderTransferFields';
import {Toaster} from 'sonner';
import './preview.css';
const doc={ticketId:'fixture',debugMode:'onsite',needConstruction:true,providerStaffNames:{constructionStaffName:null,debugStaffName:'调试甲',assistDebugStaffName:null},constructionTransferState:{canTransfer:false,reason:''}} as any;
createRoot(document.getElementById('root')!).render(<QueryClientProvider client={new QueryClient()}><main className='p-8'><DeliveryProviderTransferFields document={doc} refresh={async()=>{}}/><Toaster/></main></QueryClientProvider>);
