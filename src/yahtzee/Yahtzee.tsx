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
  onExit: () => void
}

export default function Yahtzee({ players, onExit }: YahtzeeProps) {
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

  const sheet = (index: number) => {
    const active = game.turn === index && !game.over
    return (
      <ScoreSheet
        seat={game.seats[index]}
        active={active}
        expanded={active}
        dice={active && !rolling ? dice : null}
        selected={active ? game.selected : null}
        onSelect={category => setGame(current => select(current, category))}
        onLockIn={() => setGame(current => score(current))}
      />
    )
  }

  const winner = winnerId(game)
  const points = totals(game)

  return (
    <main className="view-yahtzee">
      <div className="yahtzee-table">
        <RotatedSeat degrees={90} revealed>{sheet(0)}</RotatedSeat>

        <div className="yahtzee-centre">
          <button type="button" className="btn-ghost" onClick={onExit}>
            Exit
          </button>

          <DiceTray
            ref={tray}
            vertical
            dice={game.dice}
            held={game.held}
            disabled={rolling || game.over}
            onToggleHold={index => setGame(current => toggleHold(current, index))}
          />

          <button type="button" className="btn-primary" disabled={rolling || !canRoll(game)} onClick={handleRoll}>
            {game.rolls === 0 ? 'Roll' : 'Reroll'}
          </button>
          <span className="pile-label">{MAX_ROLLS - game.rolls} left</span>
        </div>

        <RotatedSeat degrees={-90} revealed>{sheet(1)}</RotatedSeat>

        {game.over && (
          <Result
            seats={game.seats}
            totals={points}
            winnerId={winner}
            onNewGame={() => setGame(createGame(players))}
            onExit={onExit}
          />
        )}
      </div>
    </main>
  )
}
