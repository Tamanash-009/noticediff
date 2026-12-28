import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { publishSwStatus } from './hooks/usePWAInstall.ts';
import './index.css';

const bootStart = typeof performance !== 'undefined' ? performance.now() : Date.now();

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  registerSW({
    immediate: true,
    onOfflineReady() {
      publishSwStatus('offline-ready');
    },
    onNeedRefresh() {
      publishSwStatus('update-available');
    },
    onRegisterError() {
      publishSwStatus('error');
    },
  });
} else {
  publishSwStatus('unsupported');
}

function dismissStartupSplash() {
  const splash = document.getElementById('nd-splash');
  if (!splash) return;

  const prefersReduced =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  const elapsed =
    (typeof performance !== 'undefined' ? performance.now() : Date.now()) - bootStart;
  const minVisibleMs = prefersReduced ? 0 : 420;
  const delay = Math.max(0, minVisibleMs - elapsed);

  window.setTimeout(() => {
    splash.classList.add('nd-splash-exit');
    const removeMs = prefersReduced ? 90 : 300;
    window.setTimeout(() => {
      splash.remove();
    }, removeMs);
  }, delay);
}

const rootEl = document.getElementById('root')!;
createRoot(rootEl).render(<App />);
window.requestAnimationFrame(() => dismissStartupSplash());
