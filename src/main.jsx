import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { FeedbackProvider } from './context/FeedbackContext';
import { SessionProvider } from './context/SessionContext';
import App from './App';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <FeedbackProvider>
      <SessionProvider>
        <App />
      </SessionProvider>
    </FeedbackProvider>
  </StrictMode>,
);

const splash = document.getElementById('app-splash');
if (splash) {
  setTimeout(() => {
    splash.classList.add('done');
    setTimeout(() => splash.remove(), 380);
  }, 450);
}

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}
