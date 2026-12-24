import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/tokens.css';
import './styles/global.css';
import './styles/glass.css';
import './styles/pages.css';
import './styles/hero.css';
import './styles/catalog.css';
import './styles/sections.css';
import './styles/vitrine.css';
import './styles/desenho.css';
import './styles/vidro.css';
import { App } from './App';
import { installZoomLock } from './hooks/useAndroidUX';
import { semFalta } from './utils/preguica';

const root = createRoot(document.getElementById('root')!);
const path = window.location.pathname;

if (path === '/colaborador' || path.startsWith('/colaborador/')) {
  // Área do colaborador: pacote separado, carregado só nesta rota (não pesa na loja)
  semFalta(() => import('./staff/StaffApp')).then(({ StaffApp }) => {
    root.render(
      <StrictMode>
        <StaffApp />
      </StrictMode>
    );
  });
} else {
  installZoomLock();
  root.render(
    <StrictMode>
      <App />
    </StrictMode>
  );
}
