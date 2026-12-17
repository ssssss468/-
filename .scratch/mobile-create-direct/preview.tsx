import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import Entry from '../../client/src/delivery/MobileClientEntryPage';
import Create from '../../client/src/delivery/MobileDeliveryHomePage';
import '../../client/src/index.css';
createRoot(document.getElementById('root')!).render(
  <BrowserRouter basename="/app/app_17m3k7g91jy"><Routes>
    <Route path="/delivery/m/start" element={<Entry />} />
    <Route path="/delivery/m/create" element={<Create initialCreate />} />
    <Route path="/delivery/m/home" element={<Create />} />
  </Routes></BrowserRouter>,
);
