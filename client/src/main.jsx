import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import { openingPage } from './pages/main'
import { fetchScreen } from './utils/screens'
import './index.css'
import { applyTheme } from './utils/theme'
import { watchCrashes } from './services/crashes'

applyTheme()
watchCrashes()

// A new version replaces the files of the old one, so an app left open may ask for a screen that is gone: load the new version.
const RELOADED = 'ws:screen-gone';
window.addEventListener('vite:preloadError', (event) => {
  try {
    if (!navigator.onLine || Date.now() - Number(sessionStorage.getItem(RELOADED)) < 60000) return;
    sessionStorage.setItem(RELOADED, String(Date.now()));
  } catch { return; }
  event.preventDefault();
  window.location.reload();
});

const start = () => ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)

// The logo of index.html is on screen until then. A signed-in screen waits for the account anyway, so the app starts
// asking for that at once; an open one has nothing to wait for but its own file.
const { load, open } = openingPage(window.location.pathname)
const arrived = load ? fetchScreen(load).catch(() => { /* asked for again when it is shown */ }) : null
if (open) Promise.race([arrived, new Promise((resolve) => { setTimeout(resolve, 3000) })]).then(start)
else start()

// Phones: lets the app open without a connection and receive alerts.
if (import.meta.env.PROD && 'serviceWorker' in navigator && window.matchMedia('(max-width: 1023.98px)').matches) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((err) => console.warn('Service worker not registered:', err.message));
  });
}
