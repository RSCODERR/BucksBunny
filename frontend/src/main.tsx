import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { ServerWakingNotice } from './components/layout/ServerWakingNotice';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
    <ServerWakingNotice />
  </React.StrictMode>
);
