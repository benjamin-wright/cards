import { describe, expect, it } from 'vitest'
import {
  CATEGORIES,
  canRoll,
  createGame,
  isGame,
  isOpen,
  roll,
  score,
  select,
  toggleHold,
  totals,
  upperBonus,
  winnerId,
  type Game,
} from './round'

const players = [{ id: 'a', name: 'Ada' }, { id: 'b', name: 'Bob' }]

function onlyOnesOpen(): Game {
  const game = createGame(players)
  return {
    ...game,
    seats: [
      { ...game.seats[0], scores: Object.fromEntries(CATEGORIES.filter(category => category !== 'ones').map(category => [category, 1])) },
      game.seats[1],
    ],
  }
}

describe('Go Fark turns', () => {
  it('holds dice across rolls, permits positive scores only and shares claims', () => {
    let game = roll(createGame(players), () => 0.5)
    expect(select(game, 'ones')).toBe(game)
    game = toggleHold(game, 0)
    game = roll(game, () => 0)
    expect(game.dice).toEqual([4, 1, 1, 1, 1])
    game = score(select(game, 'ones'))
    expect(game.seats[0].scores.ones).toBe(4)
    expect(game.turn).toBe(1)
    expect(game.rolls).toBe(0)
    game = roll(game, () => 0)
    expect(isOpen(game, 'ones')).toBe(false)
    expect(select(game, 'ones')).toBe(game)
  })

  it('allows rerolls when nothing matches, then forfeits the third roll', () => {
    let game = onlyOnesOpen()
    game = roll(game, () => 0.9)
    expect(canRoll(game)).toBe(true)
    expect(select(game, 'ones')).toBe(game)
    game = roll(game, () => 0.9)
    expect(canRoll(game)).toBe(true)
    game = roll(game, () => 0.9)
    expect(game.turn).toBe(1)
    expect(game.rolls).toBe(0)
    expect(game.lastForfeit).toEqual({ playerId: 'a', dice: [6, 6, 6, 6, 6] })
    expect(game.seats[0].bonuses).toBe(0)
    expect(game.seats[0].scores.ones).toBeUndefined()
    expect(isGame(game)).toBe(true)
    expect(roll(game, () => 0).lastForfeit).toBeNull()
  })

  it('awards five-of-a-kind bonus on the first claim but not merely a roll', () => {
    const rolled = roll(createGame(players), () => 0.5)
    expect(totals(rolled)).toEqual([0, 0])
    const scored = score(select(rolled, 'fours'))
    expect(scored.seats[0].bonuses).toBe(1)
    expect(totals(scored)).toEqual([120, 0])
  })

  it('awards the bonus for each later qualifying turn', () => {
    let game = score(select(roll(createGame(players), () => 0.7), 'fives'))
    game = score(select(roll(game, () => 0), 'ones'))
    game = score(select(roll(game, () => 0.9), 'chance'))
    expect(game.seats[0].bonuses).toBe(2)
    expect(totals(game)[0]).toBe(255)
  })

  it('requires deselection to reroll and does not roll after the third roll', () => {
    let game = select(roll(createGame(players), () => 0), 'ones')
    expect(canRoll(game)).toBe(false)
    game = select(game, 'ones')
    game = roll(roll(game, () => 0), () => 0)
    expect(game.rolls).toBe(3)
    expect(canRoll(game)).toBe(false)
    expect(toggleHold(game, 0)).toBe(game)
  })
})

describe('Go Fark scoring and persistence', () => {
  it('awards the upper bonus at 32, not 31', () => {
    expect(upperBonus({ fives: 25, sixes: 6 })).toBe(0)
    expect(upperBonus({ fives: 20, sixes: 12 })).toBe(35)
  })

  it('ends immediately when the last shared category is claimed and identifies ties', () => {
    const start = onlyOnesOpen()
    const finished = score(select(roll(start, () => 0), 'ones'))
    expect(finished.over).toBe(true)
    expect(finished.turn).toBe(0)
    expect(winnerId(finished)).toBe('a')
    expect(isGame(finished)).toBe(true)
    expect(canRoll(finished)).toBe(false)
    const tie: Game = { ...finished, seats: [
      { ...finished.seats[0], scores: Object.fromEntries(CATEGORIES.filter((_, index) => index % 2 === 0).map(category => [category, 1])), bonuses: 0 },
      { ...finished.seats[1], scores: Object.fromEntries(CATEGORIES.filter((_, index) => index % 2 === 1).map(category => [category, 1])), bonuses: 0 },
    ] }
    expect(isGame(tie)).toBe(true)
    expect(winnerId(tie)).toBeNull()
  })

  it('rejects invalid stored states, including duplicate or illegal claims', () => {
    const game = createGame(players)
    expect(isGame(game)).toBe(true)
    expect(isGame(null)).toBe(false)
    expect(isGame({ ...game, seats: [{ ...game.seats[0], scores: { ones: 1 } }, { ...game.seats[1], scores: { ones: 2 } }] })).toBe(false)
    expect(isGame({ ...game, seats: [{ ...game.seats[0], scores: { yahtzee: 50 } }, game.seats[1]] })).toBe(false)
    expect(isGame({ ...game, seats: [{ ...game.seats[0], scores: { ones: 0 } }, game.seats[1]] })).toBe(false)
    expect(isGame({ ...game, selected: 'ones' })).toBe(false)
    expect(isGame({ ...game, over: true })).toBe(false)
    expect(isGame({ ...game, lastForfeit: { playerId: 'a', dice: [6, 6, 6, 6, 6] } })).toBe(false)
  })
})
