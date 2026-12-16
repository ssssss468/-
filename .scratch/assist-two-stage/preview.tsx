import React from 'react';
import {createRoot} from 'react-dom/client';
import {BrowserRouter,Routes,Route} from 'react-router-dom';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import Trigger from '../../client/src/delivery/DebuggingAssistTriggerPage';
import Assignment from '../../client/src/delivery/DebuggingAssistAssignmentPage';
import Work from '../../client/src/delivery/legacy/pages/m/MyWorkPage';
import './preview.css';
createRoot(document.getElementById('root')!).render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}><BrowserRouter><Routes><Route path="/delivery/debugging-assist" element={<Trigger/>}/><Route path="/delivery/debugging-assist/:id/:requestId" element={<Assignment/>}/><Route path="/delivery/m/work/:id" element={<Work/>}/></Routes></BrowserRouter></QueryClientProvider>);
