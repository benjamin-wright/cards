import { useSyncExternalStore } from 'react'
import { registerSW } from 'virtual:pwa-register'

let updateAvailable = false
const listeners = new Set<() => void>()

const updateServiceWorker = registerSW({
  immediate: true,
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

  if (!needRefresh) return null

  return (
    <div className="pwa-update" role="status">
      <span>An update is ready.</span>
      <button type="button" className="btn-primary" onClick={() => void updateServiceWorker()}>
        Update now
      </button>
    </div>
  )
}
