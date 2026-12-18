import React from 'react';
import {createRoot} from 'react-dom/client';
import {BrowserRouter,Routes,Route,Link} from 'react-router-dom';
import Entry from '../../client/src/delivery/MobileClientEntryPage';
import Create from '../../client/src/delivery/MobileDeliveryHomePage';
import '../../client/src/index.css';
createRoot(document.getElementById('root')!).render(<BrowserRouter basename="/app/app_17jva2s4uvj"><Routes><Route path="/delivery/m/start" element={<Entry/>}/><Route path="/delivery/m/create" element={<Create initialCreate/>}/><Route path="/delivery/m/home" element={<Create/>}/><Route path="/delivery/m" element={<main><h1>我的工单目标页</h1><Link to="/delivery/m/start">返回客户端首页</Link></main>}/></Routes></BrowserRouter>);
