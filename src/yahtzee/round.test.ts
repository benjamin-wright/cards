import { describe, expect, it } from 'vitest'
import {
  MAX_ROLLS,
  canRoll,
  createGame,
  isGame,
  roll,
  rollingIndices,
  score,
  select,
  toggleHold,
  totals,
  winnerId,
  type Game,
} from './round'
import { CATEGORIES } from './types'

const players = [{ id: 'a', name: 'Ada' }, { id: 'b', name: 'Bob' }]

describe('yahtzee turns', () => {
  it('throws all five dice on the first roll', () => {
    const game = createGame(players)
    expect(rollingIndices(game)).toEqual([0, 1, 2, 3, 4])
    const rolled = roll(game, () => 0.5)
    expect(rolled.dice).toEqual([4, 4, 4, 4, 4])
    expect(rolled.rolls).toBe(1)
  })

  it('only rerolls dice that are not held, and stops after three rolls', () => {
    let game = roll(createGame(players), () => 0.5)
    game = toggleHold(game, 1)
    expect(rollingIndices(game)).toEqual([0, 2, 3, 4])
    game = roll(game, () => 0)
    expect(game.dice).toEqual([1, 4, 1, 1, 1])
    game = roll(game, () => 0)
    expect(canRoll(game)).toBe(false)
    expect(game.rolls).toBe(MAX_ROLLS)
    expect(roll(game, () => 0.9)).toBe(game)
    expect(toggleHold(game, 0)).toBe(game)
  })

  it('requires deselecting a category before rolling again', () => {
    let game = select(roll(createGame(players), () => 0.5), 'fours')
    expect(canRoll(game)).toBe(false)
    expect(roll(game, () => 0)).toBe(game)

    game = select(game, 'fours')
    expect(canRoll(game)).toBe(true)
    game = roll(game, () => 0)
    expect(game.rolls).toBe(2)
    expect(game.selected).toBeNull()
  })

  it('cannot hold or select before the first roll', () => {
    const game = createGame(players)
    expect(toggleHold(game, 0)).toBe(game)
    expect(select(game, 'chance')).toBe(game)
  })

  it('scores the selection and passes the turn', () => {
    let game = roll(createGame(players), () => 0.5)
    game = select(game, 'fours')
    game = score(game)
    expect(game.seats[0].scores).toEqual({ fours: 20 })
    expect(game.turn).toBe(1)
    expect(game.dice).toEqual([null, null, null, null, null])
    expect(game.rolls).toBe(0)
    expect(game.selected).toBeNull()
  })

  it('will not score nothing, or a filled box twice', () => {
    const rolled = roll(createGame(players), () => 0.5)
    expect(score(rolled)).toBe(rolled)

    const turnTwo = roll({ ...score(select(rolled, 'chance')), turn: 0 }, () => 0.5)
    expect(select(turnTwo, 'chance')).toBe(turnTwo)
  })

  it('counts a bonus yahtzee when the yahtzee box already holds 50', () => {
    const start = createGame(players)
    const game: Game = { ...start, seats: [{ ...start.seats[0], scores: { yahtzee: 50 } }, start.seats[1]] }
    const scored = score(select(roll(game, () => 0.5), 'fours'))
    expect(scored.seats[0].bonuses).toBe(1)
    expect(totals(scored)[0]).toBe(50 + 20 + 100)
  })
})

describe('yahtzee game end', () => {
  const nearlyDone = (): Game => {
    const start = createGame(players)
    const full = Object.fromEntries(CATEGORIES.map(category => [category, category === 'chance' ? 5 : 1]))
    const almost = Object.fromEntries(CATEGORIES.filter(category => category !== 'chance').map(category => [category, 1]))
    return { ...start, turn: 1, seats: [{ ...start.seats[0], scores: full }, { ...start.seats[1], scores: almost }] }
  }

  it('ends when both sheets are full and names the higher scorer', () => {
    const finished = score(select(roll(nearlyDone(), () => 0.9), 'chance'))
    expect(finished.over).toBe(true)
    expect(winnerId(finished)).toBe('b')
    expect(canRoll(finished)).toBe(false)
  })

  it('calls equal totals a tie', () => {
    const finished = score(select(roll(nearlyDone(), () => 0), 'chance'))
    expect(finished.over).toBe(true)
    expect(winnerId(finished)).toBeNull()
  })
})

describe('isGame', () => {
  it('accepts a fresh game and rejects corrupt data', () => {
    const game = createGame(players)
    expect(isGame(game)).toBe(true)
    expect(isGame({ ...game, turn: 2 })).toBe(false)
    expect(isGame({ ...game, rolls: 1 })).toBe(false)
    expect(isGame({ ...game, seats: [game.seats[0]] })).toBe(false)
    expect(isGame({ ...game, selected: 'nope' })).toBe(false)
    expect(isGame(null)).toBe(false)
  })
})
