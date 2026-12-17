import {createRoot} from 'react-dom/client';
import {BrowserRouter} from 'react-router-dom';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import Gate from '../../client/src/employee-auth/EmployeeAccessGate';
import Home from '../../client/src/delivery/MobileClientEntryPage';
import '../../client/src/index.css';
createRoot(document.getElementById('root')!).render(<BrowserRouter><Gate><QueryClientProvider client={new QueryClient()}><Home/></QueryClientProvider></Gate></BrowserRouter>);
