import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './ui/styles.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

// Register offline Service Worker for full-screen PWA installability (works on both root & GitHub Pages subpath)
if ('serviceWorker' in navigator && import.meta.env.PROD && window.isSecureContext) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {
      // Ignore on untrusted self-signed LAN certs; works automatically on HTTPS domains like GitHub Pages
    });
  });
}
