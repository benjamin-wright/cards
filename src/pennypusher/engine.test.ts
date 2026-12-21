import { expect, it } from 'vitest'
import {
  COLLECTION_SECONDS, createMachine, isMachine, launch, MAX_COINS, nextTurn,
  pusherY, RADIUS, STEP, step, type Coin, type Machine,
} from './engine'

const players = [
  { id: 'a', name: 'A', cash: 100 },
  { id: 'b', name: 'B', cash: 100 },
]
const coin = (id: number, x: number, y: number, overrides: Partial<Coin> = {}): Coin => ({
  id, shelf: 0, x, y, vx: 0, vy: 0, level: 0, ...overrides,
})
const machineWith = (coins: Coin[]): Machine => ({
  ...createMachine(players), coins, nextId: Math.max(-1, ...coins.map(c => c.id)) + 1,
})
const advance = (machine: Machine, count: number) => {
  for (let i = 0; i < count; i++) machine = step(machine)
  return machine
}

it('resolves edge contacts without stacking slow or lateral impacts', () => {
  const slow = step(machineWith([coin(0, 50, 60, { vy: 2 }), coin(1, 50, 69.8)]))
  expect(Math.hypot(slow.coins[1].x - slow.coins[0].x, slow.coins[1].y - slow.coins[0].y)).toBeGreaterThan(9.99)
  expect(slow.coins.map(c => c.level)).toEqual([0, 0])
  expect(slow.coins[1].vy).toBeGreaterThan(0)
  const side = step(machineWith([coin(0, 40, 60, { vx: 30 }), coin(1, 50, 60)]))
  expect(side.coins.map(c => c.level)).toEqual([0, 0])
  expect(side.coins[1].vx).toBeGreaterThan(0)
})

it('allows a fast forward coin to ride a supported coin, with friction and loss of support', () => {
  const impact = step(machineWith([coin(0, 50, 60, { vy: 30 }), coin(1, 50, 70)]))
  expect(impact.coins.map(c => c.level)).toEqual([1, 0])
  const friction = step(machineWith([
    coin(0, 50, 65, { level: 1, vx: 10 }), coin(1, 50, 65),
  ]))
  expect(friction.coins[0].level).toBe(1)
  expect(friction.coins[1].vx).toBeGreaterThan(0)
  expect(friction.coins[0].vx).toBeLessThan(9.8)
  const unsupported = step(machineWith([coin(0, 50, 65, { level: 1 })]))
  expect(unsupported.coins[0].level).toBe(0)
  const noSupport = step(machineWith([
    coin(0, 50, 60, { level: 1, vy: 30 }), coin(1, 50, 70, { level: 1 }),
  ]))
  expect(noSupport.coins.every(c => c.level === 0)).toBe(true)
})

it('constrains side walls and pushes only in the advancing part of the cycle', () => {
  const advancing = step(machineWith([coin(0, 5, pusherY(0, 0) + RADIUS, { vx: -20 })]))
  expect(advancing.coins[0].x).toBe(RADIUS)
  expect(advancing.coins[0].vx).toBeGreaterThanOrEqual(0)
  expect(advancing.coins[0].vy).toBeGreaterThan(0)
  const retreatTime = Math.PI / 1.15
  const retreat = step({ ...machineWith([coin(0, 50, pusherY(0, retreatTime) + RADIUS)]), time: retreatTime })
  expect(retreat.coins[0].vy).toBe(0)
})

it('transfers shelf-edge coins, credits only the bottom edge and retains ownership', () => {
  const initial = {
    ...machineWith([
      coin(0, 20, 99.9, { vy: 20 }),
      coin(1, 50, 99.9, { shelf: 1, vy: 20 }),
      coin(2, 80, 99.9, { shelf: 2, vy: 20 }),
    ]),
    turn: 1,
  }
  const result = step(initial)
  expect(result.coins.map(c => c.shelf)).toEqual([1, 2])
  expect(result.balances).toEqual([100, 101])
  expect(result.coins.length + result.balances[1] - initial.balances[1]).toBe(initial.coins.length)
  expect(result.coins.every(c => c.y >= pusherY(c.shelf, result.time) + RADIUS)).toBe(true)
  expect(initial.balances).toEqual([100, 100])
})

it('charges once, uses aim and power for entry velocity, and rejects invalid launches', () => {
  const start = machineWith([])
  expect(launch(start, 0, 0)).toBe(start)
  expect(launch(start, NaN, 1)).toBe(start)
  const low = launch(start, 0.5, 0.2)
  const high = launch(start, 0.5, 1)
  expect(low.balances).toEqual([99, 100])
  expect(launch(low, 0, 1)).toBe(low)
  const lowEntry = advance(low, 28).coins[0]
  const highEntry = advance(high, 28).coins[0]
  expect(highEntry.vy).toBeGreaterThan(lowEntry.vy)
  expect(highEntry.vx).toBeGreaterThan(lowEntry.vx)
  expect(lowEntry.vx).toBeGreaterThan(0)
  const left = advance(launch(start, -0.5, 1), 28).coins[0]
  expect(left.vx).toBeLessThan(0)
  expect(left.x).toBeLessThan(highEntry.x)
})

it('handles short funds, the collection window, handoff and paused simulation', () => {
  let m = { ...machineWith([]), balances: [1, 2] }
  m = launch(m, 0, 1)
  expect(m.phase).toBe('collecting')
  expect(m.remaining).toBe(COLLECTION_SECONDS)
  expect(launch(m, 0, 1)).toBe(m)
  while (m.phase === 'collecting') m = step(m)
  expect(m.phase).toBe('handoff')
  expect(step(m)).toBe(m)
  m = nextTurn(m)
  expect(m.turn).toBe(1)
  expect(m.phase).toBe('playing')
  expect(m.launches).toBe(0)
  const noFunds = { ...m, phase: 'handoff' as const, balances: [0, 0] }
  expect(nextTurn(noFunds).phase).toBe('over')
})

it('credits a payout during collection before deciding whether the game is over', () => {
  const start = {
    ...machineWith([coin(0, 50, 99.9, { shelf: 2, vy: 20 })]),
    balances: [0, 0], phase: 'collecting' as const, remaining: STEP, turn: 1,
  }
  const result = step(start)
  expect(result.balances).toEqual([0, 1])
  expect(result.phase).toBe('handoff')
  expect(nextTurn(result).turn).toBe(1)
})

it('automatically collects when the machine is full instead of trapping a turn', () => {
  const full = Array.from({ length: MAX_COINS }, (_, id) => coin(id, 50, 70))
  const almostFull = machineWith(full.slice(0, -1))
  const launched = launch(almostFull, 0, 1)
  expect(launched.phase).toBe('collecting')
  expect(launched.remaining).toBe(COLLECTION_SECONDS)
  const restored = machineWith(full)
  expect(launch(restored, 0, 1)).toBe(restored)
  expect(isMachine({ ...restored, shot: launched.shot })).toBe(false)
  expect(step(restored).phase).toBe('collecting')
  const handoff = { ...restored, phase: 'handoff' as const }
  const next = nextTurn(handoff)
  expect(next.phase).toBe('collecting')
  expect(next.remaining).toBe(COLLECTION_SECONDS)
  expect(next.turn).toBe(1)
})

it('is deterministic and conserves coins through representative seeded play with payouts', () => {
  const seeded = createMachine(players)
  expect(seeded).toEqual(createMachine(players))
  expect(advance(seeded, 90)).toEqual(advance(seeded, 90))
  let m = seeded
  let accepted = 0
  let paid = 0
  for (let turn = 0; turn < 12; turn++) {
    for (let shot = 0; shot < 3; shot++) {
      const before = m
      m = launch(m, 0, 0.65)
      expect(m).not.toBe(before)
      accepted++
      const balanceBefore = m.balances.reduce((a, b) => a + b, 0)
      m = advance(m, 60)
      paid += m.balances.reduce((a, b) => a + b, 0) - balanceBefore
    }
    const balanceBefore = m.balances.reduce((a, b) => a + b, 0)
    while (m.phase === 'collecting') m = step(m)
    paid += m.balances.reduce((a, b) => a + b, 0) - balanceBefore
    expect(isMachine(m)).toBe(true)
    expect(m.coins.length + (m.shot ? 1 : 0) + paid).toBe(seeded.coins.length + accepted)
    expect(m.balances[0] + m.balances[1]).toBe(200 - accepted + paid)
    m = nextTurn(m)
  }
  expect(paid).toBeGreaterThan(0)
}, 60_000)
