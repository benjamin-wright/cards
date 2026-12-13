import { useRef, useState } from 'react'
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
  isGame,
  isOpen,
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
  )
  const [rolling, setRolling] = useState(false)
  const tray = useRef<DiceTrayHandle>(null)
  const dice = rolledDice(game)
  const points = totals(game)
  const winner = game.seats.find(seat => seat.playerId === winnerId(game))
  const forfeited = game.lastForfeit && game.seats.find(seat => seat.playerId === game.lastForfeit?.playerId)

  async function handleRoll() {
    if (rolling || !canRoll(game)) return
    const next = roll(game)
    const finalDice = next.lastForfeit?.dice ?? rolledDice(next)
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
          <span>{forfeited.name} forfeited: {game.lastForfeit.dice.join(', ')} matched no open category.</span>
        )}
        {!game.over && !forfeited && <span>Tap dice to hold; tap a score to claim it.</span>}
      </div>

      <div className="go-fark-sheet-wrap">
        <table className="go-fark-sheet">
          <thead>
            <tr>
              <th scope="col" className={game.turn === 0 && !game.over ? 'go-fark-active' : ''}>{game.seats[0].name}</th>
              <th scope="col">Category</th>
              <th scope="col" className={game.turn === 1 && !game.over ? 'go-fark-active' : ''}>{game.seats[1].name}</th>
            </tr>
          </thead>
          <tbody>
            {CATEGORIES.map(category => (
              <tr key={category}>
                {[0, 1].map(index => {
                  const locked = game.seats[index].scores[category]
                  const preview = dice === null ? 0 : scoreCategory(category, dice)
                  const selectable = !rolling && !game.over && game.turn === index && isOpen(game, category) && preview > 0
                  const cell = (
                    <td key={index}>
                      {locked !== undefined ? <strong>{locked}</strong> : selectable ? (
                        <button
                          type="button"
                          className={`go-fark-claim${game.selected === category ? ' is-selected' : ''}`}
                          aria-label={`${CATEGORY_LABELS[category]}: ${preview} ${preview === 1 ? 'point' : 'points'}`}
                          aria-pressed={game.selected === category}
                          onClick={() => setGame(current => select(current, category))}
                        >
                          {preview}
                        </button>
                      ) : null}
                    </td>
                  )
                  return index === 0 ? [cell, <th key="label" scope="row">{CATEGORY_LABELS[category]}</th>] : cell
                })}
              </tr>
            ))}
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
      </div>

      <div className="go-fark-actions">
        {game.over ? (
          <button type="button" className="btn-primary" onClick={() => setGame(createGame(players))}>New game</button>
        ) : (
          <button
            type="button"
            className="btn-primary"
            disabled={rolling || (game.selected === null && !canRoll(game))}
            onClick={game.selected === null ? handleRoll : () => setGame(current => score(current))}
          >
            {game.selected !== null ? 'Accept' : game.rolls === 0 ? 'Roll' : 'Reroll'}
          </button>
        )}
      </div>
    </main>
  )
}
