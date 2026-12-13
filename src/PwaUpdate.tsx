import { useState, useSyncExternalStore } from 'react'
import { registerSW } from 'virtual:pwa-register'
import { applyUpdate } from './pwaUpdate'

let updateAvailable = false
const listeners = new Set<() => void>()

let reloading = false
function reload() {
  if (reloading) return
  reloading = true
  window.location.reload()
}

const updateServiceWorker = registerSW({
  immediate: true,
  onNeedReload: reload,
  onNeedRefresh() {
    updateAvailable = true
    listeners.forEach(listener => listener())
  },
  onRegisterError(error) {
    console.error('Service worker registration failed:', error)
  },
})

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && 'serviceWorker' in navigator) {
    navigator.serviceWorker.getRegistration()
      .then(registration => registration?.update())
      .catch(error => console.error('Service worker update check failed:', error))
  }
})

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function PwaUpdate() {
  const needRefresh = useSyncExternalStore(subscribe, () => updateAvailable)
  const [updating, setUpdating] = useState(false)
  const [error, setError] = useState(false)

  async function handleUpdate() {
    setUpdating(true)
    setError(false)
    try {
      await applyUpdate(navigator.serviceWorker, updateServiceWorker, reload)
    } catch (error) {
      console.error('Service worker update failed:', error)
      setError(true)
      setUpdating(false)
    }
  }

  if (!needRefresh) return null

  return (
    <div className="pwa-update" role="status">
      <span>{error ? 'Update failed. Check your connection and try again.' : 'An update is ready.'}</span>
      <button type="button" className="btn-primary" disabled={updating} onClick={() => void handleUpdate()}>
        {updating ? 'Updating…' : 'Update now'}
      </button>
    </div>
  )
}
