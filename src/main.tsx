import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  if (import.meta.env.DEV) {
    // Prevent stale service worker caches from mixing mismatched Vite pre-bundled React hashes in dev.
    const hadController = Boolean(navigator.serviceWorker.controller);
    void (async () => {
      try {
        const registrations = await navigator.serviceWorker.getRegistrations();
        await Promise.all(registrations.map((reg) => reg.unregister()));
        if ('caches' in window) {
          const keys = await window.caches.keys();
          await Promise.all(
            keys
              .filter((key) => key.startsWith('anibeats-shell-'))
              .map((key) => window.caches.delete(key))
          );
        }
        const reloadFlag = 'anibeats_dev_sw_cleared_v1';
        if ((hadController || registrations.length > 0) && !window.sessionStorage.getItem(reloadFlag)) {
          window.sessionStorage.setItem(reloadFlag, '1');
          window.location.reload();
        }
      } catch {
        // Ignore cleanup failures in restricted contexts.
      }
    })();
  } else if (import.meta.env.PROD) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js', {scope: '/'}).catch(() => {
        // Service Worker unavailable in restricted context; IndexedDB offline vault still functions
      });
    });
  }
}

createRoot(document.getElementById('root')!).render(<App />);
