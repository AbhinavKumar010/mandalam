import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

if (import.meta.env.DEV && 'serviceWorker' in navigator) {
  const resetDevelopmentServiceWorker = async () => {
    const hadController = Boolean(navigator.serviceWorker.controller)
    const registrations = await navigator.serviceWorker.getRegistrations()
    await Promise.all(registrations.map((registration) => registration.unregister()))

    if ('caches' in window) {
      const cacheNames = await caches.keys()
      await Promise.all(
        cacheNames
          .filter((name) => name.startsWith('workbox-'))
          .map((name) => caches.delete(name))
      )
    }

    const reloadKey = 'pina-dev-service-worker-reset'
    if (hadController && sessionStorage.getItem(reloadKey) !== 'done') {
      sessionStorage.setItem(reloadKey, 'done')
      window.location.reload()
    } else if (!hadController) {
      sessionStorage.removeItem(reloadKey)
    }
  }

  resetDevelopmentServiceWorker().catch((error) => {
    console.error('Could not clear the stale development service worker:', error)
  })
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
