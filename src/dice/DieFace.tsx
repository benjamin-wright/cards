import type { Die } from './dice'

/** [cx, cy] pip positions for each face in a 60×60 viewBox. */
const PIPS: Record<Die, [number, number][]> = {
  1: [[30, 30]],
  2: [[18, 42], [42, 18]],
  3: [[18, 42], [30, 30], [42, 18]],
  4: [[18, 18], [42, 18], [18, 42], [42, 42]],
  5: [[18, 18], [42, 18], [30, 30], [18, 42], [42, 42]],
  6: [[18, 18], [42, 18], [18, 30], [42, 30], [18, 42], [42, 42]],
}

/** A die face, or a "?" when the die hasn't been rolled yet. */
export default function DieFace({ value }: { value: Die | null }) {
  return (
    <svg viewBox="0 0 60 60" className="die-face" aria-hidden="true">
      {value === null ? (
        <text x="30" y="30" textAnchor="middle" dominantBaseline="central" fontSize="32" fontWeight="bold" fill="currentColor">?</text>
      ) : (
        PIPS[value].map(([cx, cy]) => <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={7} fill="currentColor" />)
      )}
    </svg>
  )
}
