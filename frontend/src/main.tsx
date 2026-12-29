import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { CrashScreen } from './components/layout/CrashScreen';
import { ServerWakingNotice } from './components/layout/ServerWakingNotice';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <CrashScreen fullPage>
      <App />
    </CrashScreen>
    <ServerWakingNotice />
  </React.StrictMode>
);
