import type { Rng } from './dice'

export type Box = { left: number; top: number; width: number; height: number }

export type Keyframes = { css: string; animName: string; durationMs: number }

// Physics model: 93% of the path is covered in the air at constant speed, the
// last 7% sliding along the floor. 56% of the time is spent in the air.
const AIR_TIME_FRAC = 0.56
const AIR_PATH_FRAC = 0.93
const FLOOR_SLIDE_EASING = 'cubic-bezier(0.1,1,0.4,1)'
const ENTRY_BASE_DURATION_MS = 1200
const ENTRY_DURATION_JITTER_MS = 100
const LAUNCH_ANGLE_MAX_RAD = 5 * (Math.PI / 180)
const ANGULAR_VEL_JITTER = 0.1
const BASE_TOTAL_ANGLE_DEG = 720
const ORIGIN_OFFSET_MULT = 2

export const EXIT_DURATION_MS = 500

function animationName(kind: 'entry' | 'exit', index: number, rng: Rng): string {
  return `die-${kind}-${index}-${Date.now()}-${Math.floor(rng() * 1e9)}`
}

/** A die thrown in from below the screen, landing exactly on `box`. */
export function buildEntryKeyframes(index: number, box: Box, viewportHeight: number, rng: Rng = Math.random): Keyframes {
  const cxFinal = box.left + box.width / 2
  const cyFinal = box.top + box.height / 2

  const cyOrigin = viewportHeight + box.height * ORIGIN_OFFSET_MULT
  const launchAngle = (rng() * 2 - 1) * LAUNCH_ANGLE_MAX_RAD
  const cxOrigin = cxFinal - (cyOrigin - cyFinal) * Math.tan(launchAngle)

  const durationMs = ENTRY_BASE_DURATION_MS + (rng() * 2 - 1) * ENTRY_DURATION_JITTER_MS

  // Whole rotations only, so the die lands the same way up as the static face.
  const angularSign = rng() > 0.5 ? 1 : -1
  const angularJitter = 1 + (rng() * 2 - 1) * ANGULAR_VEL_JITTER
  const rotations = Math.round((BASE_TOTAL_ANGLE_DEG / 360) * angularJitter)
  const totalAngle = angularSign * rotations * 360
  const startAngle = -totalAngle
  const angleAirEnd = -(1 - AIR_PATH_FRAC) * totalAngle

  const cxAirEnd = cxOrigin + AIR_PATH_FRAC * (cxFinal - cxOrigin)
  const cyAirEnd = cyOrigin + AIR_PATH_FRAC * (cyFinal - cyOrigin)

  const tx0 = cxOrigin - box.width / 2
  const ty0 = cyOrigin - box.height / 2
  const tx1 = cxAirEnd - box.width / 2
  const ty1 = cyAirEnd - box.height / 2

  const animName = animationName('entry', index, rng)
  const css =
    `@keyframes ${animName} {` +
    `0%{transform:translate(${tx0.toFixed(1)}px,${ty0.toFixed(1)}px) rotate(${startAngle.toFixed(1)}deg);animation-timing-function:linear}` +
    `${(AIR_TIME_FRAC * 100).toFixed(3)}%{transform:translate(${tx1.toFixed(1)}px,${ty1.toFixed(1)}px) rotate(${angleAirEnd.toFixed(1)}deg);animation-timing-function:${FLOOR_SLIDE_EASING}}` +
    `100%{transform:translate(${box.left.toFixed(1)}px,${box.top.toFixed(1)}px) rotate(0deg)}}`

  return { css, animName, durationMs }
}

/** A die flung off the top of the screen towards a vanishing point. */
export function buildExitKeyframes(
  index: number,
  box: Box,
  viewport: { width: number; height: number },
  rng: Rng = Math.random,
): Keyframes {
  const vanishCx = viewport.width / 2
  const vanishCy = -viewport.height

  const cxStart = box.left + box.width / 2
  const cyStart = box.top + box.height / 2
  const exitAngle = (rng() > 0.5 ? 1 : -1) * (180 + rng() * 180)

  const txEnd = vanishCx - box.width / 2
  const tyEnd = vanishCy - box.height / 2

  const startDist = Math.hypot(vanishCx - cxStart, vanishCy - cyStart)
  const vanishDist = Math.abs(vanishCy)
  const endScale = Math.max(0.05, Math.min(0.5, startDist / vanishDist))

  const animName = animationName('exit', index, rng)
  const css =
    `@keyframes ${animName} {` +
    `0%{transform:translate(${box.left.toFixed(1)}px,${box.top.toFixed(1)}px) rotate(0deg) scale(1);animation-timing-function:ease-in}` +
    `100%{transform:translate(${txEnd.toFixed(1)}px,${tyEnd.toFixed(1)}px) rotate(${exitAngle.toFixed(1)}deg) scale(${endScale.toFixed(3)})}}`

  return { css, animName, durationMs: EXIT_DURATION_MS }
}

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}
