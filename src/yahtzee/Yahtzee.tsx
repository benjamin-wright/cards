import { useRef, useState } from 'react'
import DiceTray, { type DiceTrayHandle } from '../dice/DiceTray'
import type { Die } from '../dice/dice'
import type { Player } from '../players'
import { STORAGE_KEYS, usePersistentState } from '../storage'
import RotatedSeat from '../views/RotatedSeat'
import { Result } from './Result'
import ScoreSheet from './ScoreSheet'
import {
  MAX_ROLLS,
  canRoll,
  createGame,
  isGame,
  roll,
  rolledDice,
  rollingIndices,
  score,
  select,
  toggleHold,
  totals,
  winnerId,
  type Game,
} from './round'

type YahtzeeProps = {
  players: Player[]
  /** Phone held upright: read both sides without rotating their panels. */
  upright?: boolean
  /** Motion access hasn't been granted yet, so upright mode can't be detected. */
  canEnableUpright?: boolean
  onEnableUpright?: () => void
  onExit: () => void
}

export default function Yahtzee({ players, upright = false, canEnableUpright = false, onEnableUpright, onExit }: YahtzeeProps) {
  const [game, setGame] = usePersistentState<Game>(
    STORAGE_KEYS.yahtzee,
    () => createGame(players),
    (value): value is Game => isGame(value) && value.seats.every((seat, index) => seat.playerId === players[index]?.id),
  )
  const [rolling, setRolling] = useState(false)
  const tray = useRef<DiceTrayHandle>(null)

  const dice = rolledDice(game)

  async function handleRoll() {
    if (rolling || !canRoll(game)) return
    const next = roll(game)
    setRolling(true)
    await tray.current?.roll(next.dice as Die[], rollingIndices(game))
    setGame(next)
    setRolling(false)
  }

  function handleAccept() {
    if (rolling || game.selected === null) return
    setGame(current => score(current))
  }

  const sheet = (index: number) => {
    const active = game.turn === index && !game.over
    return (
      <ScoreSheet
        seat={game.seats[index]}
        active={active}
        expanded={active}
        summaryOnly={upright && !active}
        dice={active && !rolling ? dice : null}
        selected={active ? game.selected : null}
        onSelect={category => setGame(current => select(current, category))}
      />
    )
  }

  const winner = winnerId(game)
  const points = totals(game)

  const centre = (
    <div className="yahtzee-centre">
      <button type="button" className="btn-ghost yahtzee-exit" onClick={onExit}>
        Exit
      </button>

      <DiceTray
        ref={tray}
        vertical
        dice={game.dice}
        held={game.rolls < MAX_ROLLS ? game.held : undefined}
        disabled={rolling || game.over || game.rolls >= MAX_ROLLS}
        onToggleHold={index => setGame(current => toggleHold(current, index))}
      />

      <div className="yahtzee-centre-footer">
        <span className="pile-label">{MAX_ROLLS - game.rolls} left</span>
        {canEnableUpright && onEnableUpright && (
          <button type="button" className="btn-ghost" onClick={onEnableUpright}>
            Tilt
          </button>
        )}
      </div>
    </div>
  )

  const result = game.over && (
    <Result
      seats={game.seats}
      totals={points}
      winnerId={winner}
      onNewGame={() => setGame(createGame(players))}
      onExit={onExit}
    />
  )

  return (
    <main className="view-yahtzee">
      <div className={`yahtzee-table yahtzee-table--turn-${game.turn}${upright ? ' yahtzee-table--upright' : ''}`}>
        {upright ? <div className="yahtzee-upright-seat">{sheet(0)}</div> :
          <RotatedSeat degrees={90} revealed>{sheet(0)}</RotatedSeat>}
        {centre}
        {upright ? <div className="yahtzee-upright-seat">{sheet(1)}</div> :
          <RotatedSeat degrees={-90} revealed>{sheet(1)}</RotatedSeat>}
        <button
          type="button"
          className={`btn-primary yahtzee-roll${game.selected !== null ? ' yahtzee-roll--accept' : ''}`}
          disabled={rolling || (game.selected === null && !canRoll(game))}
          onClick={game.selected === null ? handleRoll : handleAccept}
        >
          {game.selected !== null ? 'Accept' : game.rolls === 0 ? 'Roll' : 'Reroll'}
        </button>
        {result}
      </div>
    </main>
  )
}
