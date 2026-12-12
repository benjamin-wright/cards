import { describe, expect, it } from 'vitest'
import { isDieList, rollDice, rollDie, type Die } from './dice'
import { buildEntryKeyframes, buildExitKeyframes } from './rollAnimation'

const sequence = (...values: number[]) => {
  let i = 0
  return () => values[i++ % values.length]
}

describe('dice', () => {
  it('maps the random range onto faces 1-6', () => {
    expect(rollDie(() => 0)).toBe(1)
    expect(rollDie(() => 0.999)).toBe(6)
  })

  it('keeps held dice and rerolls the rest', () => {
    const current: (Die | null)[] = [6, 6, 6, 6, 6]
    expect(rollDice(current, [true, false, true, false, false], () => 0)).toEqual([6, 1, 6, 1, 1])
  })

  it('rolls dice that have no face yet even if held', () => {
    expect(rollDice([null, null], [true, true], () => 0.5)).toEqual([4, 4])
  })

  it('validates stored dice', () => {
    expect(isDieList([1, 6, 3], 3)).toBe(true)
    expect(isDieList([1, 7, 3])).toBe(false)
    expect(isDieList([1, 2], 3)).toBe(false)
  })
})

describe('roll animation', () => {
  const box = { left: 40, top: 100, width: 48, height: 48 }

  it('lands thrown dice exactly on their resting box', () => {
    const { css, animName, durationMs } = buildEntryKeyframes(2, box, 800, sequence(0.5, 0.7, 0.2))
    expect(css).toContain(`@keyframes ${animName}`)
    expect(css).toContain('100%{transform:translate(40.0px,100.0px) rotate(0deg)}')
    expect(durationMs).toBeGreaterThanOrEqual(1100)
    expect(durationMs).toBeLessThanOrEqual(1300)
  })

  it('flings discarded dice off the top of the screen', () => {
    const { css } = buildExitKeyframes(0, box, { width: 400, height: 800 }, sequence(0.9))
    expect(css).toContain('0%{transform:translate(40.0px,100.0px)')
    expect(css).toMatch(/100%\{transform:translate\([\d.-]+px,-8\d\d\.\dpx\)/)
  })
})
