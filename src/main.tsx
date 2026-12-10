import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Root } from './App';
import { ErrorBoundary } from './ui/kit';
import './styles.css';
import { applyUi } from './theme';

applyUi();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary top>
      <Root />
    </ErrorBoundary>
  </StrictMode>,
);
