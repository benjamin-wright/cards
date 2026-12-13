import { describe, expect, it } from 'vitest'
import {
  CATEGORIES,
  canRoll,
  createGame,
  isGame,
  isOpen,
  matchesCategory,
  restoreGame,
  roll,
  score,
  select,
  toggleHold,
  totals,
  upperBonus,
  winnerId,
  type Game,
} from './round'
import type { Die } from '../dice/dice'
import type { FarkCategory } from './round'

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
  it('requires at least two matching dice for every upper category', () => {
    const categories: FarkCategory[] = ['ones', 'twos', 'threes', 'fours', 'fives', 'sixes']
    categories.forEach((category, index) => {
      const face = (index + 1) as Die
      const other: Die = face === 1 ? 2 : 1
      expect(matchesCategory(category, [face, other, other, other, other])).toBe(false)
      expect(matchesCategory(category, [face, face, other, other, other])).toBe(true)
    })
    expect(matchesCategory('chance', [1, 2, 3, 4, 5])).toBe(true)
  })

  it('does not allow a single matching die to be selected or scored', () => {
    const game: Game = { ...createGame(players), dice: [5, 1, 2, 3, 4], rolls: 1 }
    expect(select(game, 'fives')).toBe(game)
    const stale = { ...game, selected: 'fives' as const }
    expect(score(stale)).toBe(stale)
  })

  it('forfeits when only one die matches the remaining upper category', () => {
    const game = onlyOnesOpen()
    const faces = [0, 0.2, 0.4, 0.6, 0.8]
    let index = 0
    const rng = () => faces[index++ % faces.length]
    const final = roll(roll(roll(game, rng), rng), rng)
    expect(final.lastForfeit).toEqual({ playerId: 'a', dice: [1, 2, 3, 4, 5] })
    expect(final.turn).toBe(1)
  })

  it('does not forfeit a third roll when another open category matches', () => {
    const game = onlyOnesOpen()
    delete game.seats[0].scores.chance
    const faces = [0, 0.2, 0.4, 0.6, 0.8]
    let index = 0
    const rng = () => faces[index++ % faces.length]
    const final = roll(roll(roll(game, rng), rng), rng)
    expect(final.turn).toBe(0)
    expect(final.rolls).toBe(3)
    expect(final.lastForfeit).toBeNull()
    expect(select(final, 'chance').selected).toBe('chance')
  })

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
  it('restores legacy turns without losing prior scores', () => {
    const game = onlyOnesOpen()
    const oldSelection: Game = { ...game, dice: [1, 2, 3, 4, 5], rolls: 2, selected: 'ones' }
    expect(isGame(oldSelection)).toBe(true)
    expect(restoreGame(oldSelection)).toEqual({ ...oldSelection, selected: null })
    const oldFinal: Game = { ...oldSelection, rolls: 3 }
    expect(isGame(oldFinal)).toBe(true)
    const restored = restoreGame(oldFinal)
    expect(restored.seats).toEqual(game.seats)
    expect(restored.lastForfeit).toEqual({ playerId: 'a', dice: [1, 2, 3, 4, 5] })
    expect(restored.turn).toBe(1)
  })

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
