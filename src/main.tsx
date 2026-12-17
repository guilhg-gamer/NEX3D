import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/tokens.css';
import './styles/global.css';
import './styles/glass.css';
import './styles/pages.css';
import './styles/hero.css';
import './styles/catalog.css';
import './styles/sections.css';
import { App } from './App';
import { installZoomLock } from './hooks/useAndroidUX';

installZoomLock();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
