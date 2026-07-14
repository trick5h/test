import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Mobile from './pages/Mobile.jsx';
import Pay from './pages/Pay.jsx';
import Screen from './pages/Screen.jsx';
import Admin from './pages/Admin.jsx';
import './styles.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <Routes>
      <Route path="/" element={<Navigate to="/m" replace />} />
      <Route path="/m" element={<Mobile />} />
      <Route path="/pay" element={<Pay />} />
      <Route path="/screen" element={<Screen />} />
      <Route path="/admin" element={<Admin />} />
    </Routes>
  </BrowserRouter>
);
