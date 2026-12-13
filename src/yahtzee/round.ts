import { isDie, rollDice, type Die, type Rng } from '../dice/dice'
import type { Player } from '../players'
import { scoreCategory, scoreYahtzee } from './categories'
import { grandTotal } from './scorecard'
import { CATEGORIES, DICE_COUNT, type Category, type PlayerScore } from './types'

export const MAX_ROLLS = 3

export type Seat = {
  playerId: string
  name: string
  scores: PlayerScore
  /** Extra Yahtzees rolled after the Yahtzee box was filled with 50. */
  bonuses: number
}

export type Game = {
  seats: Seat[]
  /** Index of the seat whose turn it is. */
  turn: number
  /** The dice in play; null until they're first rolled this turn. */
  dice: (Die | null)[]
  held: boolean[]
  rolls: number
  selected: Category | null
  over: boolean
}

export function createGame(players: Pick<Player, 'id' | 'name'>[]): Game {
  return {
    seats: players.map(player => ({ playerId: player.id, name: player.name, scores: {}, bonuses: 0 })),
    turn: 0,
    dice: Array<Die | null>(DICE_COUNT).fill(null),
    held: Array<boolean>(DICE_COUNT).fill(false),
    rolls: 0,
    selected: null,
    over: false,
  }
}

function isSeat(value: unknown): value is Seat {
  const seat = value as Partial<Seat>
  if (typeof value !== 'object' || value === null) return false
  if (typeof seat.playerId !== 'string' || typeof seat.name !== 'string') return false
  if (!Number.isInteger(seat.bonuses) || (seat.bonuses ?? 0) < 0) return false
  if (typeof seat.scores !== 'object' || seat.scores === null) return false
  return Object.entries(seat.scores).every(
    ([category, points]) => CATEGORIES.includes(category as Category) && typeof points === 'number',
  )
}

export function isGame(value: unknown): value is Game {
  const game = value as Partial<Game>
  if (typeof value !== 'object' || value === null) return false
  if (!Array.isArray(game.seats) || game.seats.length !== 2 || !game.seats.every(isSeat)) return false
  if (game.turn !== 0 && game.turn !== 1) return false
  if (!Array.isArray(game.dice) || game.dice.length !== DICE_COUNT) return false
  if (!game.dice.every(die => die === null || isDie(die))) return false
  if (!Array.isArray(game.held) || game.held.length !== DICE_COUNT || !game.held.every(held => typeof held === 'boolean')) {
    return false
  }
  if (!Number.isInteger(game.rolls) || (game.rolls ?? -1) < 0 || (game.rolls ?? 0) > MAX_ROLLS) return false
  if (game.rolls === 0 ? game.dice.some(die => die !== null) : game.dice.some(die => die === null)) return false
  if (game.selected !== null && !CATEGORIES.includes(game.selected as Category)) return false
  return typeof game.over === 'boolean'
}

export function currentSeat(game: Game): Seat {
  return game.seats[game.turn]
}

export function canRoll(game: Game): boolean {
  return !game.over && game.rolls < MAX_ROLLS && game.selected === null
}

/** The dice a roll would throw: all of them on the first roll, otherwise those not held. */
export function rollingIndices(game: Game): number[] {
  return game.dice.map((_, index) => index).filter(index => game.rolls === 0 || !game.held[index])
}

export function roll(game: Game, rng?: Rng): Game {
  if (!canRoll(game)) return game
  return {
    ...game,
    dice: rollDice(game.dice, game.rolls === 0 ? [] : game.held, rng),
    rolls: game.rolls + 1,
    selected: null,
  }
}

/** Dice can be held between rolls, but not once the last roll is used. */
export function toggleHold(game: Game, index: number): Game {
  if (game.over || game.rolls === 0 || game.rolls >= MAX_ROLLS || index < 0 || index >= DICE_COUNT) return game
  return { ...game, held: game.held.map((held, i) => (i === index ? !held : held)) }
}

/** The dice once every roll has been rolled out, or null if they haven't been rolled. */
export function rolledDice(game: Game): Die[] | null {
  return game.rolls > 0 && game.dice.every((die): die is Die => die !== null) ? game.dice : null
}

export function isOpen(game: Game, category: Category): boolean {
  return currentSeat(game).scores[category] === undefined
}

/** Picks (or un-picks) the box to score the current dice in. */
export function select(game: Game, category: Category): Game {
  if (game.over || rolledDice(game) === null || !isOpen(game, category)) return game
  return { ...game, selected: game.selected === category ? null : category }
}

/** A second Yahtzee once the Yahtzee box already holds 50 earns a bonus. */
export function isBonusYahtzee(dice: Die[], scores: PlayerScore): boolean {
  return scoreYahtzee(dice) === 50 && scores.yahtzee === 50
}

/** Locks in the selected box, then passes the turn (or ends the game). */
export function score(game: Game): Game {
  const dice = rolledDice(game)
  if (game.over || dice === null || game.selected === null || !isOpen(game, game.selected)) return game

  const seats = game.seats.map((seat, index) =>
    index !== game.turn
      ? seat
      : {
          ...seat,
          scores: { ...seat.scores, [game.selected as Category]: scoreCategory(game.selected as Category, dice) },
          bonuses: seat.bonuses + (isBonusYahtzee(dice, seat.scores) ? 1 : 0),
        },
  )
  const over = seats.every(seat => CATEGORIES.every(category => seat.scores[category] !== undefined))

  return {
    ...game,
    seats,
    turn: over ? game.turn : (game.turn + 1) % seats.length,
    dice: Array<Die | null>(DICE_COUNT).fill(null),
    held: Array<boolean>(DICE_COUNT).fill(false),
    rolls: 0,
    selected: null,
    over,
  }
}

export function totals(game: Game): number[] {
  return game.seats.map(seat => grandTotal(seat.scores, seat.bonuses))
}

/** The winning seat's player id once the game is over, or null for a tie (or while playing). */
export function winnerId(game: Game): string | null {
  if (!game.over) return null
  const points = totals(game)
  const best = Math.max(...points)
  const leaders = game.seats.filter((_, index) => points[index] === best)
  return leaders.length === 1 ? leaders[0].playerId : null
}
