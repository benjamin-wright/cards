import { useCallback, useRef, useState, type SetStateAction } from 'react'
import GameSelect from './views/GameSelect'
import PlayerSetup from './views/PlayerSetup'
import Blackjack from './blackjack/Blackjack'
import Rummy from './rummy/Rummy'
import Cribbage from './cribbage/Cribbage'
import CrazyEights from './crazyeights/CrazyEights'
import Roulette from './roulette/Roulette'
import Yahtzee from './yahtzee/Yahtzee'
import GoFark from './gofark/GoFark'
import PennyPusher from './pennypusher/PennyPusher'
import { createMachine, isMachine, type Machine } from './pennypusher/engine'
import { games } from './games'
import { deviceGate, useDeviceView } from './orientation'
import { isPlayerList, type Player, type Settlement } from './players'
import { STORAGE_KEYS, clearState, readState, writeState } from './storage'

type AppState = {
  players: Player[]
  editingPlayers: boolean
  gameId: string | null
  pennyPusher?: Machine | null
}

function isAppState(value: unknown): value is AppState {
  const state = value as Partial<AppState>
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof state.editingPlayers === 'boolean' &&
    (state.gameId === null || typeof state.gameId === 'string') &&
    isPlayerList(state.players)
  )
}

function useAppState(): [AppState, (action: SetStateAction<AppState>) => void] {
  const [state, setState] = useState<AppState>(() => {
    const stored = readState<unknown>(STORAGE_KEYS.app)
    if (!isAppState(stored)) return { players: [], editingPlayers: true, gameId: null }
    const saved = stored.pennyPusher
    return {
      ...stored,
      pennyPusher: isMachine(saved) && saved.playerIds.every((id, i) =>
        stored.players[i]?.id === id && stored.players[i]?.cash === saved.balances[i],
      ) ? saved : null,
    }
  })
  const current = useRef(state)
  const update = useCallback((action: SetStateAction<AppState>) => {
    const next = typeof action === 'function' ? action(current.current) : action
    current.current = next
    writeState(STORAGE_KEYS.app, next)
    setState(next)
  }, [])
  return [state, update]
}

function TableGame({
  gameId,
  players,
  onSettle,
  onExit,
  pennyPusher,
  onPennySnapshot,
  onPennyExit,
}: {
  gameId: string
  players: Player[]
  onSettle: (results: Settlement[]) => void
  onExit: () => void
  pennyPusher: Machine | null
  onPennySnapshot: (machine: Machine) => void
  onPennyExit: (machine: Machine) => void
}) {
  const { tilt, tiltAccess, upright, portrait, enable } = useDeviceView()
  const gate = deviceGate(portrait, tiltAccess, !['yahtzee', 'go-fark', 'penny-pusher'].includes(gameId))
  const blocked = gate !== null

  return (
    <>
      <div className="table-game" inert={blocked} aria-hidden={blocked}>
        {gameId === 'blackjack' ? (
          <Blackjack players={players} tilt={tilt} onExit={onExit} />
        ) : gameId === 'rummy' ? (
          <Rummy players={players} tilt={tilt} onExit={onExit} />
        ) : gameId === 'cribbage' ? (
          <Cribbage players={players} tilt={tilt} onExit={onExit} />
        ) : gameId === 'crazy-eights' ? (
          <CrazyEights players={players} tilt={tilt} onExit={onExit} />
        ) : gameId === 'yahtzee' ? (
          <Yahtzee
            players={players}
            upright={upright}
            canEnableUpright={tiltAccess === 'prompt'}
            onEnableUpright={enable}
            onExit={onExit}
          />
        ) : gameId === 'go-fark' ? (
          <GoFark players={players} onExit={onExit} />
        ) : gameId === 'penny-pusher' ? (
          <PennyPusher
            players={players}
            initialMachine={pennyPusher}
            paused={blocked}
            onSnapshot={onPennySnapshot}
            onExit={onPennyExit}
          />
        ) : (
          <Roulette players={players} tilt={tilt} onSettle={onSettle} onExit={onExit} />
        )}
      </div>
      {blocked && (
        <div className="device-gate" role="dialog" aria-modal="true" aria-labelledby="device-gate-title">
          {gate === 'orientation' ? (
            <>
              <h1 id="device-gate-title">Turn your device upright and lock the orientation</h1>
              <p>{gameId === 'penny-pusher'
                ? 'Keep the screen in portrait to play the machine.'
                : 'Keep the screen in portrait so you can tilt the device towards each player.'}</p>
            </>
          ) : tiltAccess === 'checking' ? (
            <>
              <h1 id="device-gate-title">Checking device tilt…</h1>
              <p>Move your device slightly to check its motion sensor.</p>
            </>
          ) : (
            <>
              <h1 id="device-gate-title">Tilt access needed</h1>
              <p>
                {tiltAccess === 'unavailable'
                  ? 'No tilt reading was received. Check your browser settings or try again.'
                  : 'Tap below to allow motion access and play using device tilt.'}
              </p>
              <button type="button" className="btn-primary" onClick={enable}>
                {tiltAccess === 'unavailable' ? 'Try tilt again' : 'Allow tilt access'}
              </button>
            </>
          )}
          <button type="button" className="btn-secondary" onClick={onExit}>
            Back to games
          </button>
        </div>
      )}
    </>
  )
}

function App() {
  const [state, setState] = useAppState()

  const { players, editingPlayers, gameId } = state
  const game = games.find(entry => entry.id === gameId) ?? null

  // Games settle from an effect, so the callback is kept stable to avoid
  // re-settling the same results on every render.
  const settle = useCallback(
    (results: Settlement[]) => {
      setState(current => ({
        ...current,
        players: current.players.map(player => {
          const result = results.find(entry => entry.playerId === player.id)
          return result === undefined ? player : { ...player, cash: result.cashAfter }
        }),
      }))
    },
    [setState],
  )

  const clearGames = () => {
    clearState(STORAGE_KEYS.blackjack)
    clearState(STORAGE_KEYS.rummy)
    clearState(STORAGE_KEYS.cribbage)
    clearState(STORAGE_KEYS.crazyEights)
    clearState(STORAGE_KEYS.roulette)
    clearState(STORAGE_KEYS.yahtzee)
    clearState(STORAGE_KEYS.goFark)
  }

  const savePenny = useCallback((machine: Machine, exit = false) => {
    setState(current => ({
      ...current,
      players: current.players.map((player, index) => ({ ...player, cash: machine.balances[index] })),
      pennyPusher: exit ? null : machine,
      gameId: exit ? null : current.gameId,
    }))
  }, [setState])

  /** Leaving a game abandons the hand in progress. */
  const leaveGame = () => {
    clearGames()
    setState(current => ({ ...current, gameId: null, pennyPusher: null }))
  }

  const editPlayers = () => {
    clearGames()
    setState(current => ({ ...current, gameId: null, editingPlayers: true }))
  }

  if (editingPlayers) {
    return (
      <div id="app">
        <PlayerSetup
          players={players}
          onConfirm={confirmed => setState({ players: confirmed, editingPlayers: false, gameId: null })}
        />
      </div>
    )
  }

  return (
    <div id="app">
      {game === null ? (
        <GameSelect
          players={players}
          onSelect={selected => setState(current => ({
            ...current,
            gameId: selected.id,
            pennyPusher: selected.id === 'penny-pusher' ? createMachine(current.players) : null,
          }))}
          onEditPlayers={editPlayers}
        />
      ) : ['blackjack', 'rummy', 'cribbage', 'crazy-eights', 'roulette', 'yahtzee', 'go-fark', 'penny-pusher'].includes(game.id) ? (
        <TableGame
          gameId={game.id}
          players={players}
          onSettle={settle}
          onExit={leaveGame}
          pennyPusher={state.pennyPusher ?? null}
          onPennySnapshot={savePenny}
          onPennyExit={machine => savePenny(machine, true)}
        />
      ) : (
        <main className="view-game-placeholder">
          <h2>{game.name}</h2>
          <p>This game hasn't been built yet.</p>
          <button type="button" className="btn-primary" onClick={leaveGame}>
            Back to games
          </button>
        </main>
      )}
    </div>
  )
}

export default App
