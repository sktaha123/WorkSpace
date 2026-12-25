import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import './index.css'
import { applyTheme } from './utils/theme'
import { language } from './utils/language'

applyTheme()
document.documentElement.lang = language

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)

// Phones: lets the app open without a connection and receive alerts.
if (import.meta.env.PROD && 'serviceWorker' in navigator && window.matchMedia('(max-width: 1023.98px)').matches) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((err) => console.warn('Service worker not registered:', err.message));
  });
}
