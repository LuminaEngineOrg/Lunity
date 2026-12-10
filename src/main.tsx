import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { DetachedPanelApp } from './components/DetachedPanelApp';
import { getDetachedPanelParam } from './core/windowSync';
import './styles/lunity.css';

const detachedPanel = getDetachedPanelParam();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {detachedPanel ? <DetachedPanelApp panelId={detachedPanel} /> : <App />}
  </React.StrictMode>
);
