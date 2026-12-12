import type { Die } from '../dice/dice'
import { scoreCategory } from './categories'
import { BONUS_YAHTZEE_VALUE, upperBonus, upperTotal, lowerTotal, grandTotal } from './scorecard'
import type { Seat } from './round'
import { CATEGORY_LABELS, LOWER_CATEGORIES, UPPER_CATEGORIES, type Category } from './types'

type ScoreSheetProps = {
  seat: Seat
  active: boolean
  /** The active player's sheet is expanded and tappable; the other is condensed. */
  expanded: boolean
  summaryOnly: boolean
  dice: Die[] | null
  selected: Category | null
  onSelect: (category: Category) => void
  onLockIn: () => void
}

function shown(points: number): string {
  return points === 0 ? '–' : String(points)
}

export default function ScoreSheet({ seat, active, expanded, summaryOnly, dice, selected, onSelect, onLockIn }: ScoreSheetProps) {
  const upper = upperTotal(seat.scores)

  const cell = (category: Category) => {
    const locked = seat.scores[category]
    const label = <span className="score-cell-label">{CATEGORY_LABELS[category]}</span>

    if (locked !== undefined) {
      return (
        <div key={category} className="score-cell score-cell--locked">
          {label}
          <strong>{shown(locked)}</strong>
        </div>
      )
    }

    if (!expanded) {
      return (
        <div key={category} className="score-cell">
          {label}
          <strong />
        </div>
      )
    }

    return (
      <button
        key={category}
        type="button"
        className={`score-cell score-cell--open${selected === category ? ' is-selected' : ''}`}
        disabled={dice === null}
        aria-pressed={selected === category}
        onClick={() => onSelect(category)}
      >
        {label}
        <strong>{dice === null ? '' : shown(scoreCategory(category, dice))}</strong>
      </button>
    )
  }

  return (
    <section
      className={`score-sheet score-sheet--${expanded ? 'expanded' : 'condensed'}${active ? ' score-sheet--active' : ''}`}
      aria-label={`${seat.name}'s score sheet`}
    >
      <header className="score-sheet-header">
        <h2>{seat.name}</h2>
        <span className="score-sheet-total">{grandTotal(seat.scores, seat.bonuses)}</span>
        {expanded && (
          <button type="button" className="btn-primary" disabled={selected === null} onClick={onLockIn}>
            Lock in
          </button>
        )}
      </header>

      {!summaryOnly ? (
        <div className="score-sheet-grid">
          {UPPER_CATEGORIES.map(cell)}
          <div className="score-cell score-cell--bonus">
            <span className="score-cell-label">Bonus</span>
            <strong>{upper}/63{upperBonus(seat.scores) > 0 ? ' +35' : ''}{seat.bonuses > 0 ? ` +${seat.bonuses}Y` : ''}</strong>
          </div>
          {LOWER_CATEGORIES.map(cell)}
        </div>
      ) : (
        <dl className="score-sheet-summary">
          <div><dt>Upper</dt><dd>{upper}</dd></div>
          <div><dt>Lower</dt><dd>{lowerTotal(seat.scores)}</dd></div>
          <div><dt>Bonus</dt><dd>{upperBonus(seat.scores) + seat.bonuses * BONUS_YAHTZEE_VALUE}</dd></div>
        </dl>
      )}
    </section>
  )
}
