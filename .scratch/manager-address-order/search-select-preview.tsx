import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import Assignment from '../../client/src/delivery/DebuggingAssistAssignmentPage';
import DebuggingAssistPanel from '../../client/src/delivery/legacy/pages/m/components/DebuggingAssistPanel';
import '../assist-two-stage/preview.css';

createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <BrowserRouter>
      <Routes>
        <Route path="/assignment/:id/:requestId" element={<Assignment />} />
        <Route path="/panel" element={<DebuggingAssistPanel ticketId="test" />} />
      </Routes>
    </BrowserRouter>
  </QueryClientProvider>,
);
