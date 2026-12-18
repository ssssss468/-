import React from 'react';import {createRoot} from 'react-dom/client';import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {Dialog} from '../../client/src/components/ui/dialog';
import {DebugTransferDialog} from '../../client/src/delivery/legacy/pages/ticket-detail/DeliveryProviderTransferFields';
import Mobile from '../../client/src/delivery/legacy/pages/m/components/DebuggingTransferActions';
import '../../client/src/index.css';
const refresh=async()=>{};
createRoot(document.getElementById('root')!).render(<QueryClientProvider client={new QueryClient()}>{location.pathname==='/mobile'?<Mobile ticketId="fixture" refresh={refresh}/>:<Dialog open><DebugTransferDialog document={{ticketId:'fixture',revision:7} as any} refresh={refresh}/></Dialog>}</QueryClientProvider>);
