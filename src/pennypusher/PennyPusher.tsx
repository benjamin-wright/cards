import { useEffect, useRef, useState, type PointerEvent } from 'react'
import type { Player } from '../players'
import { createMachine, launch, MAX_COINS, nextTurn, pusherY, STEP, step, type Machine } from './engine'

type Props = {
  players: Player[]
  initialMachine: Machine | null
  paused: boolean
  onSnapshot: (machine: Machine) => void
  onExit: (machine: Machine) => void
}

export default function PennyPusher({ players, initialMachine, paused, onSnapshot, onExit }: Props) {
  const [machine, setMachine] = useState(() => initialMachine ?? createMachine(players))
  const current = useRef(machine)
  const [aim, setAim] = useState(0)
  const [power, setPower] = useState(0.65)
  const drag = useRef<{ id: number; x: number; y: number } | null>(null)

  const commit = (next: Machine) => {
    if (next === current.current) return
    current.current = next
    setMachine(next)
    onSnapshot(next)
  }

  useEffect(() => {
    if (paused) {
      drag.current = null
      onSnapshot(current.current)
      return
    }
    let frame = 0
    let previous: number | null = null
    let accumulated = 0
    let checkpoint = 0
    const tick = (now: number) => {
      if (document.hidden) {
        previous = null
        accumulated = 0
      } else {
        if (previous !== null) accumulated += Math.min((now - previous) / 1000, 0.1)
        previous = now
        let next = current.current
        const oldBalance = next.balances[next.turn]
        const oldPhase = next.phase
        while (accumulated >= STEP) {
          next = step(next)
          accumulated -= STEP
          checkpoint += STEP
        }
        if (next !== current.current) {
          current.current = next
          setMachine(next)
          if (checkpoint >= 0.5 || oldBalance !== next.balances[next.turn] || oldPhase !== next.phase) {
            checkpoint = 0
            onSnapshot(next)
          }
        }
      }
      frame = requestAnimationFrame(tick)
    }
    const visibility = () => {
      previous = null
      accumulated = 0
      drag.current = null
      onSnapshot(current.current)
    }
    document.addEventListener('visibilitychange', visibility)
    frame = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(frame)
      document.removeEventListener('visibilitychange', visibility)
    }
  }, [paused, onSnapshot])

  const canLaunch = machine.phase === 'playing' && machine.shot === null &&
    machine.balances[machine.turn] >= 1 && machine.coins.length < MAX_COINS

  const beginDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (!canLaunch || paused || !event.isPrimary || event.button !== 0) return
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY }
    setAim(0)
    setPower(0)
  }
  const moveDrag = (event: PointerEvent<HTMLDivElement>) => {
    const start = drag.current
    if (!start || start.id !== event.pointerId) return
    setAim(Math.max(-1, Math.min(1, (start.x - event.clientX) / 90)))
    setPower(Math.max(0, Math.min(1, (event.clientY - start.y) / 100)))
  }
  const endDrag = (event: PointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const start = drag.current
    if (!start || start.id !== event.pointerId) return
    drag.current = null
    if (!cancelled && !paused) {
      const pull = Math.max(0, Math.min(1, (event.clientY - start.y) / 100))
      const direction = Math.max(-1, Math.min(1, (start.x - event.clientX) / 90))
      if (pull >= 0.08) commit(launch(current.current, direction, pull))
    }
  }

  return (
    <main className="view-penny-pusher">
      <header className="penny-header">
        <strong>Penny Pusher</strong>
        <button type="button" className="btn-ghost" onClick={() => onExit(current.current)}>Exit</button>
      </header>
      <div className="penny-status">
        <span><strong>{players[machine.turn].name}</strong> · {3 - machine.launches} launches left</span>
        <span>{players.map((player, index) => `${player.name}: £${machine.balances[index]}`).join(' · ')}</span>
      </div>
      <div className="penny-machine">
        <svg viewBox="0 0 100 325" role="img" aria-label="Three shelves of coins and moving pushers">
          {[0, 1, 2].map(shelf => (
            <g key={shelf} transform={`translate(0 ${shelf * 105})`}>
              <rect className="penny-shelf" x="0" y="0" width="100" height="100" rx="2" />
              <rect className="penny-pusher" x="1" y="0" width="98" height={pusherY(shelf, machine.time)} rx="2" />
              <path className="penny-lip" d="M 0 100 H 100" />
              {machine.coins.filter(coin => coin.shelf === shelf)
                .sort((a, b) => a.level - b.level || a.y - b.y)
                .map(coin => (
                  <g key={coin.id} transform={`translate(${coin.x} ${coin.y - coin.level * 1.5})`}>
                    <circle className="penny-coin-shadow" cy="1" r="5" />
                    <circle className="penny-coin" r="4.6" />
                    <circle className="penny-coin-inner" r="3.1" />
                  </g>
                ))}
            </g>
          ))}
          {machine.shot && (
            <circle className="penny-shot" cx={50 + (machine.shot.x - 50) * machine.shot.progress}
              cy={320 * (1 - machine.shot.progress) + 10 * machine.shot.progress} r="5" />
          )}
        </svg>
      </div>
      {machine.phase === 'collecting' ? (
        <div className="penny-message" role="status">
          {machine.coins.length + (machine.shot ? 1 : 0) >= MAX_COINS && 'Machine full. '}
          Collecting for {players[machine.turn].name}: {Math.ceil(machine.remaining)}s
        </div>
      ) : machine.phase === 'handoff' ? (
        <div className="penny-message" role="status">
          <span>Machine paused. Pass to {players[machine.balances[1 - machine.turn] >= 1 ? 1 - machine.turn : machine.turn].name}.</span>
          <button type="button" className="btn-primary" onClick={() => commit(nextTurn(current.current))}>Next turn</button>
        </div>
      ) : machine.phase === 'over' ? (
        <div className="penny-message" role="status">No player has £1 to launch. <button type="button" className="btn-primary" onClick={() => onExit(current.current)}>Back to games</button></div>
      ) : (
        <div className="penny-controls">
          <div
            className={`penny-launcher${canLaunch ? '' : ' is-disabled'}`}
            onPointerDown={beginDrag}
            onPointerMove={moveDrag}
            onPointerUp={event => endDrag(event, false)}
            onPointerCancel={event => endDrag(event, true)}
            onLostPointerCapture={event => endDrag(event, true)}
          >
            Pull down and sideways, then release to launch
            <span className="penny-pull-indicator" aria-hidden="true">
              {aim < -0.1 ? '←' : aim > 0.1 ? '→' : '↑'} {Math.round(power * 100)}%
            </span>
          </div>
          <div className="penny-inputs">
            <label>Aim <input type="range" min="-100" max="100" value={Math.round(aim * 100)} onChange={event => setAim(Number(event.target.value) / 100)} disabled={!canLaunch} /></label>
            <label>Power <input type="range" min="8" max="100" value={Math.round(Math.max(0.08, power) * 100)} onChange={event => setPower(Number(event.target.value) / 100)} disabled={!canLaunch} /></label>
            <button type="button" className="btn-primary" disabled={!canLaunch} onClick={() => commit(launch(current.current, aim, Math.max(power, 0.08)))}>Launch £1</button>
          </div>
        </div>
      )}
    </main>
  )
}
