import type { Player } from '../players'

export const STEP = 1 / 60
export const COLLECTION_SECONDS = 4
export const RADIUS = 5
const WIDTH = 100
const LENGTH = 100
export const MAX_COINS = 240
const DIAMETER = RADIUS * 2
const SOLVER_PASSES = 5

export type Coin = {
  id: number
  shelf: number
  x: number
  y: number
  vx: number
  vy: number
  level: number
}

type Shot = { x: number; power: number; aim: number; progress: number }
export type Machine = {
  version: 1
  playerIds: string[]
  balances: number[]
  coins: Coin[]
  shot: Shot | null
  nextId: number
  turn: number
  launches: number
  phase: 'playing' | 'collecting' | 'handoff' | 'over'
  remaining: number
  time: number
}

function affordable(balance: number) {
  return balance >= 1
}

export function createMachine(players: Player[]): Machine {
  const coins: Coin[] = []
  for (let shelf = 0; shelf < 3; shelf++) {
    for (let row = 0; row < 7; row++) {
      for (let col = 0; col < 8; col++) {
        coins.push({
          id: coins.length,
          shelf,
          x: 10 + col * 11 + (row % 2) * 4,
          y: 40 + row * 9.4,
          vx: 0,
          vy: 0,
          level: 0,
        })
      }
    }
  }
  const balances = players.map(player => player.cash)
  const turn = balances.findIndex(affordable)
  return {
    version: 1,
    playerIds: players.map(player => player.id),
    balances,
    coins,
    shot: null,
    nextId: coins.length,
    turn: turn < 0 ? 0 : turn,
    launches: 0,
    phase: turn < 0 ? 'over' : 'playing',
    remaining: 0,
    time: 0,
  }
}

function finite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

export function isMachine(value: unknown): value is Machine {
  if (typeof value !== 'object' || value === null) return false
  const m = value as Partial<Machine>
  if (m.version !== 1 || !Array.isArray(m.playerIds) || m.playerIds.length !== 2 ||
    !m.playerIds.every(id => typeof id === 'string') || new Set(m.playerIds).size !== 2 ||
    !Array.isArray(m.balances) || m.balances.length !== 2 || !m.balances.every(finite) ||
    !Array.isArray(m.coins) || m.coins.length > MAX_COINS || !Number.isSafeInteger(m.nextId) || m.nextId! < 0 ||
    !Number.isInteger(m.turn) || (m.turn !== 0 && m.turn !== 1) ||
    !Number.isInteger(m.launches) || m.launches! < 0 || m.launches! > 3 ||
    !['playing', 'collecting', 'handoff', 'over'].includes(m.phase ?? '') ||
    !finite(m.remaining) || m.remaining < 0 || m.remaining > COLLECTION_SECONDS ||
    !finite(m.time) || m.time < 0) return false
  const ids = new Set<number>()
  for (const coin of m.coins) {
    if (typeof coin !== 'object' || coin === null || !Number.isInteger(coin.id) ||
      coin.id < 0 || coin.id >= m.nextId! || ids.has(coin.id) ||
      !Number.isInteger(coin.shelf) || coin.shelf < 0 || coin.shelf > 2 ||
      !finite(coin.x) || coin.x < RADIUS || coin.x > WIDTH - RADIUS ||
      !finite(coin.y) || coin.y < 0 || coin.y > LENGTH ||
      !finite(coin.vx) || !finite(coin.vy) ||
      !Number.isInteger(coin.level) || coin.level < 0 || coin.level > 2) return false
    ids.add(coin.id)
  }
  if (m.shot !== null) {
    const shot = m.shot
    if (!shot || m.coins.length >= MAX_COINS ||
      !finite(shot.x) || shot.x < RADIUS || shot.x > WIDTH - RADIUS ||
      !finite(shot.power) || shot.power < 0 || shot.power > 1 ||
      !finite(shot.aim) || Math.abs(shot.aim) > 1 ||
      !finite(shot.progress) || shot.progress < 0 || shot.progress >= 1) return false
  }
  return true
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))

export function launch(machine: Machine, aim: number, power: number): Machine {
  if (machine.phase !== 'playing' || machine.shot !== null || !affordable(machine.balances[machine.turn]) ||
    machine.coins.length >= MAX_COINS || !finite(aim) || !finite(power) || power <= 0) return machine
  const balances = [...machine.balances]
  balances[machine.turn] -= 1
  const launches = machine.launches + 1
  const collecting = launches === 3 || !affordable(balances[machine.turn]) ||
    machine.coins.length + 1 >= MAX_COINS
  return {
    ...machine,
    balances,
    launches,
    phase: collecting ? 'collecting' : 'playing',
    remaining: collecting ? COLLECTION_SECONDS : 0,
    shot: { x: clamp(50 + aim * 38, RADIUS, WIDTH - RADIUS), aim: clamp(aim, -1, 1), power: clamp(power, 0, 1), progress: 0 },
  }
}

export function nextTurn(machine: Machine): Machine {
  if (machine.phase !== 'handoff') return machine
  const other = 1 - machine.turn
  const turn = affordable(machine.balances[other]) ? other : machine.turn
  const hasMoney = machine.balances.some(affordable)
  const full = machine.coins.length >= MAX_COINS
  return {
    ...machine,
    turn,
    launches: 0,
    phase: !hasMoney ? 'over' : full ? 'collecting' : 'playing',
    remaining: hasMoney && full ? COLLECTION_SECONDS : 0,
  }
}

export function pusherY(shelf: number, time: number): number {
  return 23 + 13 * Math.sin(time * 1.15 + shelf * 1.3)
}

function resolvePair(a: Coin, b: Coin, coins: Coin[]) {
  if (a.shelf !== b.shelf) return
  let dx = b.x - a.x
  let dy = b.y - a.y
  let distance = Math.hypot(dx, dy)
  if (distance >= DIAMETER) return
  if (distance < 0.001) {
    dx = a.id < b.id ? 0.001 : -0.001
    dy = 0
    distance = 0.001
  }
  const nx = dx / distance
  const ny = dy / distance
  if (a.level !== b.level) {
    // Friction transfers some tangential velocity between overlapping layers.
    if (Math.abs(a.level - b.level) !== 1) return
    const friction = 0.025 * (1 - distance / DIAMETER)
    const dvx = (b.vx - a.vx) * friction
    const dvy = (b.vy - a.vy) * friction
    a.vx += dvx
    a.vy += dvy
    b.vx -= dvx
    b.vy -= dvy
    return
  }
  const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny
  const upper = a.y < b.y ? a : b
  const lower = upper === a ? b : a
  const supported = lower.level === 0 || coins.some(coin => coin !== lower &&
    coin.shelf === lower.shelf && coin.level === lower.level - 1 &&
    Math.hypot(coin.x - lower.x, coin.y - lower.y) < RADIUS * 1.7)
  if (closing > 18 && upper.level < 2 &&
    lower.y - upper.y > 1 && upper.vy - lower.vy > 12 && supported) {
    upper.level++
    upper.x = lower.x + (upper.x - lower.x) * (RADIUS * 1.6 / distance)
    upper.y = lower.y + (upper.y - lower.y) * (RADIUS * 1.6 / distance)
    upper.vx *= 0.7
    upper.vy *= 0.7
    return
  }
  const overlap = (DIAMETER - distance) / 2
  a.x -= nx * overlap
  a.y -= ny * overlap
  b.x += nx * overlap
  b.y += ny * overlap
  if (closing > 0) {
    const impulse = closing * 0.52
    a.vx -= impulse * nx
    a.vy -= impulse * ny
    b.vx += impulse * nx
    b.vy += impulse * ny
  }
}

function constrain(coin: Coin, time: number, previousTime: number) {
  const face = pusherY(coin.shelf, time)
  if (coin.y < face + RADIUS) {
    coin.y = face + RADIUS
    coin.vy = Math.max(coin.vy, (face - pusherY(coin.shelf, previousTime)) / STEP, 0)
  }
  if (coin.x < RADIUS) {
    coin.x = RADIUS
    coin.vx = Math.max(coin.vx, 0)
  } else if (coin.x > WIDTH - RADIUS) {
    coin.x = WIDTH - RADIUS
    coin.vx = Math.min(coin.vx, 0)
  }
}

// Rebuild each pass because contact resolution moves coins between cells.
function resolveContacts(coins: Coin[]) {
  const cells = new Map<string, number[]>()
  const key = (shelf: number, x: number, y: number) => `${shelf}:${x}:${y}`
  for (let i = 0; i < coins.length; i++) {
    const coin = coins[i]
    const cell = key(coin.shelf, Math.floor(coin.x / DIAMETER), Math.floor(coin.y / DIAMETER))
    const bucket = cells.get(cell)
    if (bucket) bucket.push(i)
    else cells.set(cell, [i])
  }
  for (let i = 0; i < coins.length; i++) {
    const coin = coins[i]
    const x = Math.floor(coin.x / DIAMETER)
    const y = Math.floor(coin.y / DIAMETER)
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (const j of cells.get(key(coin.shelf, x + dx, y + dy)) ?? []) {
          if (j > i) resolvePair(coin, coins[j], coins)
        }
      }
    }
  }
}

/** Advance exactly one fixed step; callers control elapsed time and pausing. */
export function step(machine: Machine): Machine {
  if (machine.phase === 'handoff' || machine.phase === 'over') return machine
  const next: Machine = {
    ...machine,
    balances: [...machine.balances],
    coins: machine.coins.map(coin => ({ ...coin })),
    shot: machine.shot ? { ...machine.shot } : null,
    time: machine.time + STEP,
  }
  if (next.phase === 'playing' && next.coins.length >= MAX_COINS) {
    next.phase = 'collecting'
    next.remaining = COLLECTION_SECONDS
  }
  if (next.shot) {
    next.shot.progress += STEP / 0.45
    if (next.shot.progress >= 1) {
      const { x, aim, power } = next.shot
      next.coins.push({ id: next.nextId++, shelf: 0, x, y: pusherY(0, next.time) + RADIUS, vx: aim * (4 + power * 14), vy: 8 + power * 26, level: 0 })
      next.shot = null
    }
  }
  for (const coin of next.coins) {
    constrain(coin, next.time, machine.time)
    coin.x += coin.vx * STEP
    coin.y += coin.vy * STEP
    coin.vx *= 0.98
    coin.vy *= 0.98
  }
  for (let pass = 0; pass < SOLVER_PASSES; pass++) {
    resolveContacts(next.coins)
    for (const coin of next.coins) constrain(coin, next.time, machine.time)
  }
  for (const coin of next.coins) {
    if (coin.level > 0 && !next.coins.some(other => other !== coin && other.shelf === coin.shelf &&
      other.level === coin.level - 1 && Math.hypot(other.x - coin.x, other.y - coin.y) < RADIUS * 1.7)) {
      coin.level--
    }
    if (coin.y >= LENGTH) {
      if (coin.shelf === 2) {
        next.balances[next.turn] += 1
        coin.shelf = 3
      } else {
        coin.shelf++
        coin.y = pusherY(coin.shelf, next.time) + RADIUS
        coin.level = 0
        coin.vy = Math.max(coin.vy, 12)
      }
    }
  }
  next.coins = next.coins.filter(coin => coin.shelf < 3)
  if (next.phase === 'collecting') {
    next.remaining = Math.max(0, next.remaining - STEP)
    if (next.remaining === 0) next.phase = next.balances.some(affordable) ? 'handoff' : 'over'
  }
  return next
}
