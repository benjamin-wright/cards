export async function applyUpdate(
  serviceWorker: ServiceWorkerContainer,
  updateServiceWorker: () => Promise<void>,
  reload: () => void,
): Promise<void> {
  const registration = await serviceWorker.getRegistration()
  if (!registration) throw new Error('Service worker is not registered')

  const waiting = registration.waiting
  if (!waiting) {
    reload()
    return
  }

  await new Promise<void>((resolve, reject) => {
    const cleanup = () => {
      clearTimeout(timeout)
      waiting.removeEventListener('statechange', onStateChange)
    }
    const onStateChange = () => {
      if (waiting.state === 'activated') {
        cleanup()
        reload()
        resolve()
      } else if (waiting.state === 'redundant') {
        cleanup()
        reject(new Error('The waiting service worker became redundant'))
      }
    }
    const timeout = setTimeout(() => {
      cleanup()
      reject(new Error('Timed out waiting for the update to activate'))
    }, 10000)

    waiting.addEventListener('statechange', onStateChange)
    onStateChange()
    void updateServiceWorker().catch(error => {
      cleanup()
      reject(error)
    })
  })
}
