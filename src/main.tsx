import '@fontsource/barlow-condensed/latin-600.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { ReactFlowProvider } from '@xyflow/react';
import './styles/tokens.css';
import './styles/app.css';
import { App } from './App';
import { loadStudio, startSaving } from './api';

startSaving();
loadStudio();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ReactFlowProvider>
      <App />
    </ReactFlowProvider>
  </StrictMode>,
);
