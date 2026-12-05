import './styles.css';
import './app-enhancements.css';
import './logo-image.css';
import './pwa.css';
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import ErrorBoundary from './components/ErrorBoundary.jsx';

if (typeof window !== 'undefined') {
  window.gm_authFailure = () => {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  };
  const origConsoleError = console.error;
  console.error = (...args) => {
    origConsoleError.apply(console, args);
    const msg = args.map((a) => String(a)).join(' ');
    if (msg.includes('OverQuotaMapError') || msg.includes('QuotaExceededError')) {
      window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
    }
  };
}

const rootElement = document.getElementById('root');
if (rootElement) {
  ReactDOM.createRoot(rootElement).render(
    <React.StrictMode>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </React.StrictMode>
  );
}

function launchRequestedMode() {
  if (typeof window === 'undefined') return;

  const url = new URL(window.location.href);
  const mode = url.searchParams.get('mode');
  if (mode !== 'voice' && mode !== 'camera') return;

  let attempts = 0;
  const launch = () => {
    const target = mode === 'voice'
      ? document.querySelector('[data-testid="voice-call-button"]')
      : document.querySelector('input[type="file"][accept="image/*"]');

    if (target) {
      if (mode === 'camera') {
        target.setAttribute('capture', 'environment');
        target.removeAttribute('multiple');
      }
      target.click();
      url.searchParams.delete('mode');
      window.history.replaceState(
        window.history.state,
        '',
        `${url.pathname}${url.search}${url.hash}`
      );
      return;
    }

    attempts += 1;
    if (attempts < 90) window.requestAnimationFrame(launch);
  };

  window.requestAnimationFrame(launch);
}

launchRequestedMode();

if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js?v=28')
      .then((reg) => reg.update().catch(() => {}))
      .catch((error) => {
        console.error('Service worker registration failed:', error);
      });
  });
}
