import React from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import MyWorkPage from '../../client/src/delivery/legacy/pages/m/MyWorkPage';
import Panel from '../../client/src/delivery/legacy/pages/m/components/AcceptanceExecutionPanel';
import '../../client/src/index.css';
const id = '11111111-1111-4111-8111-111111111111';
const readOnly = new URLSearchParams(location.search).get('mode') === 'pc';
createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={['/delivery/m/work/' + id + '?task=acceptance&category=acceptance']}>
      <Routes><Route path="/delivery/m/work/:id" element={readOnly
        ? <main className="p-6"><Panel ticketId={id} managerView readOnly /></main> : <MyWorkPage />} /></Routes>
    </MemoryRouter><Toaster />
  </QueryClientProvider>,
);
