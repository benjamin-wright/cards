import { isDie, isDieList, rollDice, type Die, type Rng } from '../dice/dice'
import type { Player } from '../players'
import { scoreCategory, scoreYahtzee } from '../yahtzee/categories'
import { lowerTotal, upperTotal } from '../yahtzee/scorecard'
import { CATEGORIES as YAHTZEE_CATEGORIES, DICE_COUNT, UPPER_CATEGORIES, type Category, type PlayerScore } from '../yahtzee/types'

export type FarkCategory = Exclude<Category, 'yahtzee'>
export const CATEGORIES: FarkCategory[] = YAHTZEE_CATEGORIES.filter((category): category is FarkCategory => category !== 'yahtzee')
export const MAX_ROLLS = 3
export const UPPER_THRESHOLD = 32
export const UPPER_BONUS = 35
export const FIVE_BONUS = 100

export type Seat = {
  playerId: string
  name: string
  scores: Partial<Record<FarkCategory, number>>
  bonuses: number
}

export type Game = {
  seats: Seat[]
  turn: number
  dice: (Die | null)[]
  held: boolean[]
  rolls: number
  selected: FarkCategory | null
  over: boolean
  lastForfeit: { playerId: string; dice: Die[] } | null
  /** Missing only in games saved before bonuses were awarded on rolling. */
  fiveBonusAwarded?: boolean
}

function isCategory(value: unknown): value is FarkCategory {
  return typeof value === 'string' && CATEGORIES.some(category => category === value)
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
    lastForfeit: null,
    fiveBonusAwarded: false,
  }
}

function isSeat(value: unknown): value is Seat {
  if (typeof value !== 'object' || value === null) return false
  const seat = value as Partial<Seat>
  if (typeof seat.playerId !== 'string' || typeof seat.name !== 'string') return false
  if (!Number.isInteger(seat.bonuses) || (seat.bonuses ?? -1) < 0) return false
  if (typeof seat.scores !== 'object' || seat.scores === null || Array.isArray(seat.scores)) return false
  return Object.entries(seat.scores).every(([category, points]) =>
    isCategory(category) && typeof points === 'number' && Number.isInteger(points) && points > 0 && points <= 40,
  )
}

export function isGame(value: unknown): value is Game {
  if (typeof value !== 'object' || value === null) return false
  const game = value as Partial<Game>
  if (!Array.isArray(game.seats) || game.seats.length !== 2 || !game.seats.every(isSeat)) return false
  if (game.seats[0].playerId === game.seats[1].playerId || (game.turn !== 0 && game.turn !== 1)) return false
  if (!Array.isArray(game.dice) || game.dice.length !== DICE_COUNT || !game.dice.every(die => die === null || isDie(die))) return false
  if (!Array.isArray(game.held) || game.held.length !== DICE_COUNT || !game.held.every(held => typeof held === 'boolean')) return false
  if (!Number.isInteger(game.rolls) || (game.rolls ?? -1) < 0 || (game.rolls ?? 4) > MAX_ROLLS) return false
  if (game.rolls === 0 ? game.dice.some(die => die !== null) || game.held.some(Boolean) : game.dice.some(die => die === null)) return false
  if (typeof game.over !== 'boolean') return false
  if (game.fiveBonusAwarded !== undefined && typeof game.fiveBonusAwarded !== 'boolean') return false
  if (game.rolls === 0 && game.fiveBonusAwarded === true) return false
  if (CATEGORIES.some(category => game.seats![0].scores[category] !== undefined && game.seats![1].scores[category] !== undefined)) return false
  const allClaimed = CATEGORIES.every(category => game.seats!.some(seat => seat.scores[category] !== undefined))
  if (game.over !== allClaimed || (game.over && game.rolls !== 0)) return false
  if (game.lastForfeit !== null) {
    if (typeof game.lastForfeit !== 'object' || game.lastForfeit === undefined ||
        !game.seats.some(seat => seat.playerId === game.lastForfeit?.playerId) ||
        game.lastForfeit.playerId === game.seats[game.turn].playerId ||
        !isDieList(game.lastForfeit.dice, DICE_COUNT) || game.rolls !== 0 || game.over) return false
  }
  if (game.selected !== null) {
    if (!isCategory(game.selected) || game.over || game.rolls === 0 ||
        game.seats.some(seat => seat.scores[game.selected!] !== undefined) ||
        !isDieList(game.dice, DICE_COUNT) || scoreCategory(game.selected, game.dice) <= 0) return false
  }
  return true
}

export function rolledDice(game: Game): Die[] | null {
  return game.rolls > 0 && isDieList(game.dice, DICE_COUNT) ? game.dice : null
}

export function isOpen(game: Game, category: FarkCategory): boolean {
  return game.seats.every(seat => seat.scores[category] === undefined)
}

export function matchesCategory(category: FarkCategory, dice: Die[]): boolean {
  const points = scoreCategory(category, dice)
  return UPPER_CATEGORIES.includes(category) ? points >= 2 * (UPPER_CATEGORIES.indexOf(category) + 1) : points > 0
}

export function matchingCategories(game: Game, dice: Die[]): FarkCategory[] {
  return CATEGORIES.filter(category => isOpen(game, category) && matchesCategory(category, dice))
}

export function canRoll(game: Game): boolean {
  return !game.over && game.rolls < MAX_ROLLS && game.selected === null
}

export function rollingIndices(game: Game): number[] {
  return game.dice.map((_, index) => index).filter(index => game.rolls === 0 || !game.held[index])
}

function nextTurn(game: Game): Game {
  return {
    ...game,
    turn: game.over ? game.turn : (game.turn + 1) % game.seats.length,
    dice: Array<Die | null>(DICE_COUNT).fill(null),
    held: Array<boolean>(DICE_COUNT).fill(false),
    rolls: 0,
    selected: null,
    fiveBonusAwarded: false,
  }
}

export function roll(game: Game, rng?: Rng): Game {
  if (!canRoll(game)) return game
  const dice = rollDice(game.dice, game.rolls === 0 ? [] : game.held, rng)
  const earnsBonus = !game.fiveBonusAwarded && scoreYahtzee(dice) === 50
  const seats = earnsBonus
    ? game.seats.map((seat, index) => index === game.turn ? { ...seat, bonuses: seat.bonuses + 1 } : seat)
    : game.seats
  return {
    ...game, seats, dice, rolls: game.rolls + 1, lastForfeit: null,
    fiveBonusAwarded: game.fiveBonusAwarded === true || earnsBonus,
  }
}

export function forfeit(game: Game): Game {
  const dice = rolledDice(game)
  if (game.over || game.rolls !== MAX_ROLLS || game.selected !== null || dice === null) return game
  return nextTurn({ ...game, lastForfeit: { playerId: game.seats[game.turn].playerId, dice } })
}

export function toggleHold(game: Game, index: number): Game {
  if (game.over || game.rolls === 0 || game.rolls >= MAX_ROLLS || !Number.isInteger(index) || index < 0 || index >= DICE_COUNT) return game
  return { ...game, held: game.held.map((held, i) => i === index ? !held : held) }
}

export function select(game: Game, category: FarkCategory): Game {
  const dice = rolledDice(game)
  if (game.over || dice === null || !isCategory(category) || !isOpen(game, category) || !matchesCategory(category, dice)) return game
  return { ...game, selected: game.selected === category ? null : category }
}

export function score(game: Game): Game {
  const dice = rolledDice(game)
  const category = game.selected
  if (game.over || dice === null || category === null || !isOpen(game, category) || !matchesCategory(category, dice)) return game
  const seats = game.seats.map((seat, index) => index === game.turn ? {
    ...seat,
    scores: { ...seat.scores, [category]: scoreCategory(category, dice) },
  } : seat)
  const over = CATEGORIES.every(entry => seats.some(seat => seat.scores[entry] !== undefined))
  return nextTurn({ ...game, seats, over, lastForfeit: null })
}

/** Preserve existing scores while adapting a saved turn to the current rules. */
export function restoreGame(game: Game): Game {
  const dice = rolledDice(game)
  if (game.fiveBonusAwarded === undefined) {
    const earnsBonus = dice !== null && scoreYahtzee(dice) === 50
    game = {
      ...game,
      fiveBonusAwarded: earnsBonus,
      seats: earnsBonus
        ? game.seats.map((seat, index) => index === game.turn ? { ...seat, bonuses: seat.bonuses + 1 } : seat)
        : game.seats,
    }
  }
  if (dice === null) return game
  if (game.selected !== null && !matchesCategory(game.selected, dice)) return { ...game, selected: null }
  return game
}

export function upperBonus(scores: PlayerScore): number {
  return upperTotal(scores) >= UPPER_THRESHOLD ? UPPER_BONUS : 0
}

export function totals(game: Game): number[] {
  return game.seats.map(seat => upperTotal(seat.scores) + upperBonus(seat.scores) + lowerTotal(seat.scores) + seat.bonuses * FIVE_BONUS)
}

export function winnerId(game: Game): string | null {
  if (!game.over) return null
  const points = totals(game)
  return points[0] === points[1] ? null : game.seats[points[0] > points[1] ? 0 : 1].playerId
}
