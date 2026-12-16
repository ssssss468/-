import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import DebuggingTransferPage from '@client/src/delivery/DebuggingTransferPage';
import WorkInfoDetails from '@client/src/delivery/legacy/pages/m/components/WorkInfoDetails';
import { axiosForBackend } from './sdk-http';
import '@client/src/index.css';

// The renderer below only adapts the HTTP response to the actual production component.
function Work() {
  const [work, setWork] = useState<any>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    axiosForBackend.get('/api/delivery-migrated/mobile-work/' + location.pathname.split('/').pop())
      .then(({ data }) => setWork(data)).catch(e => setError(e.response?.data?.error?.message || e.message));
  }, []);
  return <main className="mx-auto max-w-2xl p-4">{error && <p role="alert">{error}</p>}{work && <WorkInfoDetails work={work} />}</main>;
}
createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <BrowserRouter><Routes>
      <Route path="/delivery/debugging-transfer/:id/:requestId" element={<DebuggingTransferPage />} />
      <Route path="/delivery/m/work/:id" element={<Work />} />
    </Routes></BrowserRouter>
  </QueryClientProvider>,
);
