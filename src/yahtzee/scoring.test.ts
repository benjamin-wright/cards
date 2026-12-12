import { describe, expect, it } from 'vitest'
import type { Die } from '../dice/dice'
import {
  scoreCategory,
  scoreChance,
  scoreFourOfAKind,
  scoreFullHouse,
  scoreLargeStraight,
  scoreSmallStraight,
  scoreThreeOfAKind,
  scoreYahtzee,
} from './categories'
import { grandTotal, upperBonus, upperTotal } from './scorecard'

const d = (...values: number[]): Die[] => values as Die[]

describe('yahtzee categories', () => {
  it('scores the upper section by face', () => {
    expect(scoreCategory('twos', d(2, 2, 2, 4, 5))).toBe(6)
    expect(scoreCategory('sixes', d(1, 2, 3, 4, 5))).toBe(0)
  })

  it('sums all dice for of-a-kind hands', () => {
    expect(scoreThreeOfAKind(d(3, 3, 3, 4, 5))).toBe(18)
    expect(scoreThreeOfAKind(d(1, 2, 3, 4, 5))).toBe(0)
    expect(scoreFourOfAKind(d(3, 3, 3, 3, 5))).toBe(17)
    expect(scoreFourOfAKind(d(3, 3, 3, 4, 5))).toBe(0)
  })

  it('needs exactly a pair and three of a kind for a full house', () => {
    expect(scoreFullHouse(d(6, 6, 6, 1, 1))).toBe(25)
    expect(scoreFullHouse(d(3, 3, 3, 3, 5))).toBe(0)
  })

  it('finds straights regardless of order or duplicates', () => {
    expect(scoreSmallStraight(d(6, 4, 3, 5, 1))).toBe(30)
    expect(scoreSmallStraight(d(1, 1, 2, 3, 5))).toBe(0)
    expect(scoreLargeStraight(d(5, 4, 3, 2, 6))).toBe(40)
    expect(scoreLargeStraight(d(1, 2, 3, 4, 6))).toBe(0)
  })

  it('scores yahtzee and chance', () => {
    expect(scoreYahtzee(d(4, 4, 4, 4, 4))).toBe(50)
    expect(scoreYahtzee(d(4, 4, 4, 4, 5))).toBe(0)
    expect(scoreChance(d(1, 2, 3, 4, 5))).toBe(15)
  })
})

describe('yahtzee totals', () => {
  const upper = { ones: 3, twos: 6, threes: 9, fours: 12, fives: 15, sixes: 18 }

  it('awards the upper bonus at 63', () => {
    expect(upperTotal(upper)).toBe(63)
    expect(upperBonus(upper)).toBe(35)
    expect(upperBonus({ ones: 1 })).toBe(0)
  })

  it('adds bonus yahtzees at 100 each', () => {
    expect(grandTotal({ ...upper, chance: 20 }, 2)).toBe(63 + 35 + 20 + 200)
  })
})
