import { LOWER_CATEGORIES, UPPER_CATEGORIES, type PlayerScore } from './types'

const UPPER_BONUS_THRESHOLD = 63
const UPPER_BONUS_VALUE = 35
export const BONUS_YAHTZEE_VALUE = 100

export function upperTotal(scores: PlayerScore): number {
  return UPPER_CATEGORIES.reduce((sum, cat) => sum + (scores[cat] ?? 0), 0)
}

export function upperBonus(scores: PlayerScore): number {
  return upperTotal(scores) >= UPPER_BONUS_THRESHOLD ? UPPER_BONUS_VALUE : 0
}

export function lowerTotal(scores: PlayerScore): number {
  return LOWER_CATEGORIES.reduce((sum, cat) => sum + (scores[cat] ?? 0), 0)
}

export function grandTotal(scores: PlayerScore, bonusYahtzees = 0): number {
  return upperTotal(scores) + upperBonus(scores) + lowerTotal(scores) + bonusYahtzees * BONUS_YAHTZEE_VALUE
}
