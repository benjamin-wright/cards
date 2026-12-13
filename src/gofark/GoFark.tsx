import { useEffect, useRef, useState } from 'react'
import DiceTray, { type DiceTrayHandle } from '../dice/DiceTray'
import type { Player } from '../players'
import { STORAGE_KEYS, usePersistentState } from '../storage'
import { scoreCategory } from '../yahtzee/categories'
import { upperTotal } from '../yahtzee/scorecard'
import { CATEGORY_LABELS } from '../yahtzee/types'
import {
  CATEGORIES,
  FIVE_BONUS,
  MAX_ROLLS,
  UPPER_THRESHOLD,
  canRoll,
  createGame,
  forfeit,
  isGame,
  isOpen,
  matchingCategories,
  matchesCategory,
  restoreGame,
  roll,
  rolledDice,
  rollingIndices,
  score,
  select,
  toggleHold,
  totals,
  upperBonus,
  winnerId,
  type Game,
} from './round'

type Props = {
  players: Player[]
  onExit: () => void
}

export default function GoFark({ players, onExit }: Props) {
  const [game, setGame] = usePersistentState<Game>(
    STORAGE_KEYS.goFark,
    () => createGame(players),
    (value): value is Game => isGame(value) && value.seats.every((seat, index) => seat.playerId === players[index]?.id),
    restoreGame,
  )
  const [rolling, setRolling] = useState(false)
  const tray = useRef<DiceTrayHandle>(null)
  const result = useRef<HTMLDialogElement>(null)
  const dice = rolledDice(game)
  const points = totals(game)
  const winner = game.seats.find(seat => seat.playerId === winnerId(game))
  const forfeited = game.lastForfeit && game.seats.find(seat => seat.playerId === game.lastForfeit?.playerId)
  const mustForfeit = game.rolls === MAX_ROLLS && game.selected === null
  const noMatches = dice !== null && matchingCategories(game, dice).length === 0

  useEffect(() => {
    if (game.over && result.current && !result.current.open) result.current.showModal()
  }, [game.over])

  async function handleRoll() {
    if (rolling || !canRoll(game)) return
    const next = roll(game)
    const finalDice = rolledDice(next)
    if (finalDice === null) throw new Error('A roll must produce five dice')
    setRolling(true)
    try {
      await tray.current?.roll(finalDice, rollingIndices(game))
      setGame(next)
    } finally {
      setRolling(false)
    }
  }

  return (
    <main className="view-go-fark">
      <header className="go-fark-header">
        <h1>Go Fark</h1>
        <button type="button" className="btn-ghost" onClick={onExit}>Exit</button>
      </header>
      <div className="go-fark-dice">
        <DiceTray
          ref={tray}
          dice={game.dice}
          held={game.rolls < MAX_ROLLS ? game.held : undefined}
          disabled={rolling || game.over || game.rolls >= MAX_ROLLS}
          onToggleHold={index => setGame(current => toggleHold(current, index))}
        />
      </div>
      <div className="go-fark-status" aria-live="polite">
        {game.over ? (winner ? `${winner.name} wins!` : "It's a tie!") : `${game.seats[game.turn].name}'s turn · ${MAX_ROLLS - game.rolls} rolls left`}
        {forfeited && game.lastForfeit && (
          <span>{forfeited.name} forfeited with: {game.lastForfeit.dice.join(', ')}.</span>
        )}
        {!game.over && !forfeited && (
          <span>{mustForfeit && noMatches ? 'No open category matches. Press Forfeit to end your turn.' : 'Tap dice to hold; choose a panel, then accept.'}</span>
        )}
      </div>

      <div className="go-fark-sheet-wrap">
        <ul className="go-fark-categories" aria-label="Score categories">
          {CATEGORIES.map(category => {
            const owner = game.seats.findIndex(seat => seat.scores[category] !== undefined)
            const selected = game.selected === category
            const side = owner !== -1 ? owner : selected ? game.turn : null
            const preview = dice === null ? null : scoreCategory(category, dice)
            const selectable = !rolling && !game.over && dice !== null && isOpen(game, category) && matchesCategory(category, dice)
            const value = owner !== -1 ? game.seats[owner].scores[category] : selectable ? preview : null
            const description = owner !== -1
              ? `${CATEGORY_LABELS[category]}, ${game.seats[owner].name}: ${value} points`
              : selectable ? `${CATEGORY_LABELS[category]}: ${value} points` : CATEGORY_LABELS[category]

            return (
              <li className="go-fark-category-row" key={category}>
                <button
                  type="button"
                  className={`go-fark-panel${side === null ? '' : ` go-fark-panel--side-${side}`}${selected ? ' is-selected' : ''}${owner !== -1 ? ' is-claimed' : ''}`}
                  disabled={!selectable}
                  aria-label={description}
                  aria-pressed={selectable ? selected : undefined}
                  onClick={() => setGame(current => select(current, category))}
                >
                  <span>{CATEGORY_LABELS[category]}</span>
                  {value !== null && <strong>{value}</strong>}
                </button>
              </li>
            )
          })}
        </ul>
      </div>
      <table className="go-fark-sheet" aria-label="Score totals">
        <thead>
          <tr>
            <th scope="col" className={game.turn === 0 && !game.over ? 'go-fark-active' : ''}>{game.seats[0].name}</th>
            <th scope="col">Score</th>
            <th scope="col" className={game.turn === 1 && !game.over ? 'go-fark-active' : ''}>{game.seats[1].name}</th>
          </tr>
        </thead>
        <tbody>
            <tr className="go-fark-summary">
              <td>{upperTotal(game.seats[0].scores)}/{UPPER_THRESHOLD}</td>
              <th scope="row">Upper</th>
              <td>{upperTotal(game.seats[1].scores)}/{UPPER_THRESHOLD}</td>
            </tr>
            <tr className="go-fark-summary">
              <td>+{upperBonus(game.seats[0].scores)}</td>
              <th scope="row">Upper bonus</th>
              <td>+{upperBonus(game.seats[1].scores)}</td>
            </tr>
            <tr className="go-fark-summary">
              <td>+{game.seats[0].bonuses * FIVE_BONUS}</td>
              <th scope="row">Five bonus</th>
              <td>+{game.seats[1].bonuses * FIVE_BONUS}</td>
            </tr>
            <tr className="go-fark-total">
              <td>{points[0]}</td>
              <th scope="row">Total</th>
              <td>{points[1]}</td>
            </tr>
        </tbody>
      </table>

      <div className="go-fark-actions">
        {game.over ? (
          <button type="button" className="btn-primary" onClick={() => setGame(createGame(players))}>New game</button>
        ) : (
          <button
            type="button"
            className={`btn-primary${game.selected !== null ? ' go-fark-action--accept' : mustForfeit ? ' go-fark-action--forfeit' : ''}`}
            disabled={rolling}
            onClick={game.selected !== null
              ? () => setGame(current => score(current))
              : mustForfeit ? () => setGame(current => forfeit(current)) : handleRoll}
          >
            {game.selected !== null ? 'Accept' : mustForfeit ? 'Forfeit' : game.rolls === 0 ? 'Roll' : 'Reroll'}
          </button>
        )}
      </div>
      {game.over && (
        <dialog
          ref={result}
          className="go-fark-result"
          aria-modal="true"
          aria-labelledby="go-fark-result-title"
          onCancel={event => event.preventDefault()}
        >
          <h2 id="go-fark-result-title">{winner ? `${winner.name} wins!` : "It's a tie!"}</h2>
          <p>Game finished</p>
          {winner && <p>Won by {Math.abs(points[0] - points[1])} points</p>}
          <dl>
            {game.seats.map((seat, index) => (
              <div key={seat.playerId}><dt>{seat.name}</dt><dd>{points[index]} points</dd></div>
            ))}
          </dl>
          <div className="go-fark-result-actions">
            <button type="button" className="btn-primary" onClick={() => setGame(createGame(players))}>New game</button>
            <button type="button" className="btn-secondary" onClick={onExit}>Back to games</button>
          </div>
        </dialog>
      )}
    </main>
  )
}
