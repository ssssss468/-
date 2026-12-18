import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { ErrorBoundary } from 'react-error-boundary';

import { AppContainer } from '@lark-apaas/client-toolkit/components/AppContainer';
import { ErrorRender } from '@lark-apaas/client-toolkit/components/ErrorRender';

import RoutesComponent from './app.tsx';
import './index.css';
import { createPortal } from 'react-dom';
import { Toaster } from '@client/src/components/ui/sonner';
import { installBackendErrorHandling } from '@client/src/lib/backend-http-errors';
import EmployeeAccessGate from './employee-auth/EmployeeAccessGate';
import { employeeApiBase } from './employee-auth/employee-http';
import { axiosForBackend } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { TooltipProvider } from '@/components/ui/tooltip';
import { ConfigProvider } from 'antd';
import zhCN from 'antd/locale/zh_CN';

const portal = (window as unknown as { __platform__?: { employeePortal?: boolean } }).__platform__?.employeePortal === true;
const CLIENT_BASE_PATH = portal ? employeeApiBase() : process.env.CLIENT_BASE_PATH || '/';
if (portal) axiosForBackend.defaults.baseURL = CLIENT_BASE_PATH;
const portalQuery = new QueryClient({ defaultOptions: { queries: { retry: false } } });
installBackendErrorHandling();

const MainApp = () => {
  const content = <ErrorBoundary
    fallbackRender={({ error, resetErrorBoundary }) => (
      <ErrorRender error={error as Error} resetErrorBoundary={resetErrorBoundary} />
    )}
  >
    <RoutesComponent />
    {createPortal(<Toaster />, document.body)}
  </ErrorBoundary>;
  return (
    <BrowserRouter basename={CLIENT_BASE_PATH}>
      <EmployeeAccessGate>
        {portal ? <QueryClientProvider client={portalQuery}><ConfigProvider locale={zhCN}>
          <TooltipProvider>{content}</TooltipProvider>
        </ConfigProvider></QueryClientProvider> : <AppContainer defaultTheme="light">{content}</AppContainer>}
      </EmployeeAccessGate>
    </BrowserRouter>
  );
};

createRoot(document.getElementById('root')!).render(<MainApp />);
