import React from 'react';
import ReactDOM from 'react-dom/client';
import 'katex/dist/katex.min.css';
import './index.css';
import { App } from './App.js';
import { ErrorBoundary } from './components/ErrorBoundary.js';
import { isTauriRuntime } from './services/tauriBridge.js';

// Global runtime diagnostics for uncaught script errors & rejected promises
window.addEventListener('error', (event) => {
  console.error('[Forma Runtime Error]', event.error ?? event.message, {
    filename: event.filename,
    lineno: event.lineno,
    colno: event.colno,
  });
});

window.addEventListener('unhandledrejection', (event) => {
  console.error('[Forma Unhandled Rejection]', event.reason);
});

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>,
);

const isEmbeddedTauriContext =
  isTauriRuntime() ||
  window.location.hostname === 'tauri.localhost' ||
  window.location.protocol === 'tauri:';

if ('serviceWorker' in navigator) {
  if (isEmbeddedTauriContext) {
    // Tauri bundles assets natively; never run a PWA Service Worker on tauri.localhost.
    // Defensively purge any legacy SW or forma-pwa-* caches without touching IndexedDB.
    void navigator.serviceWorker
      .getRegistrations()
      .then((regs) => Promise.all(regs.map((r) => r.unregister().catch(() => false))))
      .catch(() => {});
    if ('caches' in window) {
      void caches
        .keys()
        .then((keys) =>
          Promise.all(
            keys
              .filter((k) => k.startsWith('forma-pwa-'))
              .map((k) => caches.delete(k).catch(() => false)),
          ),
        )
        .catch(() => {});
    }
  } else if (import.meta.env.PROD) {
    // Register offline-first Service Worker for Web / Android PWA installability only
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch(() => {
        // Ignore SW registration failure in non-HTTPS contexts
      });
    });
  }
}
