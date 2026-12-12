import { Fragment } from 'react'
import type { Seat } from './round'
import { BONUS_YAHTZEE_VALUE, lowerTotal, upperBonus, upperTotal } from './scorecard'
import { CATEGORIES, CATEGORY_LABELS } from './types'

type Props = {
  seats: Seat[]
  totals: number[]
  winnerId: string | null
  onNewGame: () => void
  onExit: () => void
}

export function Result({ seats, totals, winnerId, onNewGame, onExit }: Props) {
  const winner = seats.find(seat => seat.playerId === winnerId)
  const best = Math.max(...totals)

  const rows: { label: string; values: (string | number)[]; kind?: 'sub' | 'total' }[] = [
    ...CATEGORIES.map(category => ({
      label: CATEGORY_LABELS[category],
      values: seats.map(seat => seat.scores[category] ?? 0),
    })),
    { label: 'Upper subtotal', kind: 'sub', values: seats.map(seat => upperTotal(seat.scores)) },
    {
      label: 'Upper bonus (63+)',
      values: seats.map(seat => {
        const bonus = upperBonus(seat.scores)
        return bonus > 0 ? `+${bonus}` : '–'
      }),
    },
    { label: 'Lower subtotal', kind: 'sub', values: seats.map(seat => lowerTotal(seat.scores)) },
    {
      label: `Bonus Yahtzees (+${BONUS_YAHTZEE_VALUE} each)`,
      values: seats.map(seat => (seat.bonuses > 0 ? `+${seat.bonuses * BONUS_YAHTZEE_VALUE}` : '–')),
    },
    { label: 'Total', kind: 'total', values: totals },
  ]

  return (
    <div className="yahtzee-result" role="dialog" aria-labelledby="yahtzee-result-title">
      <h2 id="yahtzee-result-title">{winner ? `${winner.name} wins!` : "It's a tie!"}</h2>
      {winner && <p className="yahtzee-result-margin">by {best - Math.min(...totals)} points</p>}

      <div className="yahtzee-result-grid" role="table">
        <span className="yahtzee-result-corner" />
        {seats.map((seat, index) => (
          <span
            key={seat.playerId}
            className={`yahtzee-result-name${totals[index] === best ? ' yahtzee-result-name--best' : ''}`}
          >
            {seat.name}
          </span>
        ))}
        {rows.map(row => (
          <Fragment key={row.label}>
            <span className={`yahtzee-result-label${row.kind ? ` yahtzee-result-row--${row.kind}` : ''}`}>
              {row.label}
            </span>
            {row.values.map((value, index) => (
              <span
                key={seats[index].playerId}
                className={`yahtzee-result-value${row.kind ? ` yahtzee-result-row--${row.kind}` : ''}`}
              >
                {value}
              </span>
            ))}
          </Fragment>
        ))}
      </div>

      <div className="yahtzee-result-actions">
        <button type="button" className="btn-primary" onClick={onNewGame}>New game</button>
        <button type="button" className="btn-secondary" onClick={onExit}>Back to games</button>
      </div>
    </div>
  )
}
