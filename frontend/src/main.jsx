import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import './styles/index.css'

// Start the API while visitors fill in the sign-in form. Never block rendering.
if (import.meta.env.PROD) {
  fetch('/api/v1/health', { cache: 'no-store' }).catch(() => {})
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
