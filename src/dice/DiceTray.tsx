import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react'
import { createPortal } from 'react-dom'
import type { Die } from './dice'
import DieFace from './DieFace'
import {
  EXIT_DURATION_MS,
  buildEntryKeyframes,
  buildExitKeyframes,
  prefersReducedMotion,
} from './rollAnimation'

export type DiceTrayHandle = {
  /**
   * Throws the dice at `rolling` indices: the old faces fly off, then `finals`
   * fly in. Resolves once they've landed, so the caller can commit the new
   * values then.
   */
  roll: (finals: readonly Die[], rolling: readonly number[]) => Promise<void>
}

type DiceTrayProps = {
  /** Current face of each die, or null when it hasn't been rolled yet. */
  dice: readonly (Die | null)[]
  held?: readonly boolean[]
  /** Makes dice tappable to hold; omit for a display-only tray. */
  onToggleHold?: (index: number) => void
  disabled?: boolean
  label?: string
  /** Stacks the dice in a column instead of a row. */
  vertical?: boolean
  ref?: Ref<DiceTrayHandle>
}

type OverlayDie = {
  key: string
  value: Die
  animName: string
  durationMs: number
  width: number
  height: number
}

const SETTLE_MS = 80

/** A row of dice that can be held, and that animates when thrown. */
export default function DiceTray({ dice, held = [], onToggleHold, disabled = false, label = 'Dice', vertical = false, ref }: DiceTrayProps) {
  const [overlay, setOverlay] = useState<OverlayDie[]>([])
  const [hidden, setHidden] = useState<ReadonlySet<number>>(new Set())

  const buttons = useRef<(HTMLButtonElement | null)[]>([])
  const style = useRef<HTMLStyleElement | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const latest = useRef(dice)
  useEffect(() => {
    latest.current = dice
  }, [dice])

  const inject = useCallback((css: string) => {
    if (style.current === null) {
      style.current = document.createElement('style')
      document.head.appendChild(style.current)
    }
    style.current.textContent = css
  }, [])

  useEffect(() => () => {
    if (timer.current !== null) clearTimeout(timer.current)
    style.current?.remove()
    style.current = null
  }, [])

  const wait = useCallback((ms: number) => new Promise<void>(resolve => {
    timer.current = setTimeout(resolve, ms)
  }), [])

  const fly = useCallback(async (
    indices: readonly number[],
    faces: readonly (Die | null)[],
    build: (index: number, box: DOMRect) => { css: string; animName: string; durationMs: number },
  ) => {
    const entries = indices.flatMap(index => {
      const box = buttons.current[index]?.getBoundingClientRect()
      const face = faces[index]
      if (box === undefined || face === null || face === undefined) return []
      return [{ index, face, box, ...build(index, box) }]
    })

    inject(entries.map(entry => entry.css).join('\n'))
    setHidden(new Set(indices))
    setOverlay(entries.map(entry => ({
      key: `${entry.index}-${entry.animName}`,
      value: entry.face,
      animName: entry.animName,
      durationMs: entry.durationMs,
      width: entry.box.width,
      height: entry.box.height,
    })))

    await wait(Math.max(0, ...entries.map(entry => entry.durationMs)) + SETTLE_MS)
    setOverlay([])
  }, [inject, wait])

  useImperativeHandle(ref, () => ({
    async roll(finals, rolling) {
      if (prefersReducedMotion()) return

      const viewport = { width: window.innerWidth, height: window.innerHeight }
      try {
        const leaving = rolling.filter(index => latest.current[index] != null)
        if (leaving.length > 0) {
          await fly(leaving, latest.current, (index, box) => ({
            ...buildExitKeyframes(index, box, viewport),
            durationMs: EXIT_DURATION_MS,
          }))
        }
        await fly(rolling, finals, (index, box) => buildEntryKeyframes(index, box, viewport.height))
      } finally {
        setOverlay([])
        setHidden(new Set())
      }
    },
  }), [fly])

  return (
    <>
      {overlay.length > 0 && createPortal(
        <div className="dice-animation-overlay" aria-hidden="true">
          {overlay.map(die => (
            <div
              key={die.key}
              className="die-animated-overlay"
              style={{ width: die.width, height: die.height, animation: `${die.animName} ${die.durationMs}ms both` }}
            >
              <DieFace value={die.value} />
            </div>
          ))}
        </div>,
        document.body,
      )}

      <div
        className={`dice-tray${vertical ? ' dice-tray--column' : ''}`}
        role="group"
        aria-label={label}
        style={vertical ? undefined : { gridTemplateColumns: `repeat(${dice.length}, minmax(0, 1fr))` }}
      >
        {dice.map((value, index) => {
          const keep = held[index] === true && value !== null
          return (
            <button
              key={index}
              ref={node => { buttons.current[index] = node }}
              type="button"
              className={`die-button${keep ? ' die-button--keep' : ''}${hidden.has(index) ? ' die-button--hidden' : ''}`}
              onClick={() => onToggleHold?.(index)}
              disabled={disabled || onToggleHold === undefined || value === null}
              aria-pressed={onToggleHold === undefined ? undefined : keep}
              aria-label={value === null ? 'Die not yet rolled' : `Die ${value}${keep ? ', held' : ''}`}
            >
              <DieFace value={value} />
            </button>
          )
        })}
      </div>
    </>
  )
}
