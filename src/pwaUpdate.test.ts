import { afterEach, describe, expect, it, vi } from 'vitest'
import { applyUpdate } from './pwaUpdate'

class WaitingWorker extends EventTarget {
  state: ServiceWorkerState = 'installed'

  changeState(state: ServiceWorkerState) {
    this.state = state
    this.dispatchEvent(new Event('statechange'))
  }
}

function container(waiting: WaitingWorker | null): ServiceWorkerContainer {
  const registration = { waiting } as ServiceWorkerRegistration
  return { getRegistration: vi.fn().mockResolvedValue(registration) } as Partial<ServiceWorkerContainer> as ServiceWorkerContainer
}

afterEach(() => vi.useRealTimers())

describe('applying a service worker update', () => {
  it('reloads after the waiting worker activates even without a controllerchange event', async () => {
    const worker = new WaitingWorker()
    const reload = vi.fn()
    const update = vi.fn().mockImplementation(async () => worker.changeState('activated'))
    await applyUpdate(container(worker), update, reload)
    expect(update).toHaveBeenCalledOnce()
    expect(reload).toHaveBeenCalledOnce()
  })

  it('reloads if the update was already activated in another client', async () => {
    const reload = vi.fn()
    const update = vi.fn()
    await applyUpdate(container(null), update, reload)
    expect(reload).toHaveBeenCalledOnce()
    expect(update).not.toHaveBeenCalled()
  })

  it('reports an activation timeout instead of silently doing nothing', async () => {
    vi.useFakeTimers()
    const worker = new WaitingWorker()
    const reload = vi.fn()
    const result = applyUpdate(container(worker), vi.fn().mockResolvedValue(undefined), reload)
    const failure = expect(result).rejects.toThrow('Timed out waiting for the update to activate')
    await vi.advanceTimersByTimeAsync(10000)
    await failure
    worker.changeState('activated')
    expect(reload).not.toHaveBeenCalled()
  })

  it('reports a worker that becomes redundant', async () => {
    const worker = new WaitingWorker()
    const result = applyUpdate(container(worker), async () => worker.changeState('redundant'), vi.fn())
    await expect(result).rejects.toThrow('The waiting service worker became redundant')
  })

  it('reports a failed update request and stops listening to the worker', async () => {
    const worker = new WaitingWorker()
    const reload = vi.fn()
    const result = applyUpdate(container(worker), async () => { throw new Error('Update request failed') }, reload)
    await expect(result).rejects.toThrow('Update request failed')
    worker.changeState('activated')
    expect(reload).not.toHaveBeenCalled()
  })
})
