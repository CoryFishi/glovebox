import './early.ts';
import './base.css';
import './shell.css';
import './pages.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { desktop } from './desktop.ts';
import { markScrolling } from './scrolling.ts';

markScrolling();
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// The desktop app has its files at hand and needs no copy of them.
if (import.meta.env.PROD && !desktop && 'serviceWorker' in navigator && location.protocol.startsWith('http')) {
  void navigator.serviceWorker.register('sw.js');
  navigator.serviceWorker.addEventListener('controllerchange', keepCars, { once: true });
}

/** On the first visit the car is there before the service worker is. Asking for it once more lets the worker keep a copy. */
function keepCars() {
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries() as PerformanceResourceTiming[]) {
      if (entry.workerStart === 0 && entry.name.includes('/cars/')) void fetch(entry.name);
    }
  }).observe({ type: 'resource', buffered: true });
}
