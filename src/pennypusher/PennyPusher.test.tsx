import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import type { Player } from '../players'
import PennyPusher from './PennyPusher'
import { createMachine } from './engine'

const players: Player[] = [
  { id: 'a', name: 'Ada', cash: 10 },
  { id: 'b', name: 'Ben', cash: 10 },
]

function render(machine = createMachine(players)) {
  return renderToStaticMarkup(
    <PennyPusher players={players} initialMachine={machine} paused={false} onSnapshot={vi.fn()} onExit={vi.fn()} />,
  )
}

describe('Penny Pusher', () => {
  it('shows the machine, active player and accessible launch controls', () => {
    const html = render()
    expect(html).toContain('Three shelves of coins and moving pushers')
    expect(html).toContain('Ada')
    expect(html).toContain('3 launches left')
    expect(html).toContain('Launch £1')
    expect(html).toContain('type="range"')
  })

  it('shows collection and handoff instead of controls', () => {
    const machine = createMachine(players)
    const collecting = render({ ...machine, phase: 'collecting', launches: 3, remaining: 2 })
    expect(collecting).toContain('Collecting for Ada: ')
    expect(collecting).not.toContain('Launch £1')
    const handoff = render({ ...machine, phase: 'handoff', launches: 3 })
    expect(handoff).toContain('Machine paused. Pass to Ben.')
    expect(handoff).toContain('Next turn')
  })

  it('shows the out-of-cash message and balances', () => {
    const machine = createMachine(players.map(player => ({ ...player, cash: 0 })))
    const html = render(machine)
    expect(html).toContain('No player has £1 to launch.')
    expect(html).toContain('Ada: £0')
    expect(html).toContain('Ben: £0')
  })
})
