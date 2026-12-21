import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import App from './App'
import { createMachine, launch } from './pennypusher/engine'

const players = [
  { id: 'a', name: 'Ada', cash: 10 },
  { id: 'b', name: 'Ben', cash: 10 },
]

function restore(value: unknown) {
  vi.stubGlobal('window', {
    localStorage: { getItem: () => JSON.stringify(value) },
  })
}

afterEach(() => vi.unstubAllGlobals())

describe('penny pusher integration', () => {
  it('resumes a validated machine and balances without motion-sensor permission', () => {
    const machine = launch(createMachine(players), 0.5, 0.8)
    restore({
      players: players.map((player, index) => ({ ...player, cash: machine.balances[index] })),
      editingPlayers: false,
      gameId: 'penny-pusher',
      pennyPusher: machine,
    })
    const html = renderToStaticMarkup(<App />)
    expect(html).toContain('2 launches left')
    expect(html).toContain('Ada: £9')
    expect(html).not.toContain('Tilt access needed')
  })

  it('discards an invalid saved machine without losing app balances', () => {
    restore({
      players,
      editingPlayers: false,
      gameId: 'penny-pusher',
      pennyPusher: { ...createMachine(players), coins: 'corrupt' },
    })
    const html = renderToStaticMarkup(<App />)
    expect(html).toContain('3 launches left')
    expect(html).toContain('Ada: £10')
  })
})
