import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import type { Player } from '../players'
import Yahtzee from './Yahtzee'
import { createGame, roll, score, select, toggleHold, type Game } from './round'

const players: Player[] = [
  { id: 'a', name: 'Ada', cash: 100 },
  { id: 'b', name: 'Bob', cash: 100 },
]

function restore(value: unknown) {
  vi.stubGlobal('window', {
    localStorage: { getItem: (key: string) => (key === 'cards.yahtzee' ? JSON.stringify(value) : null) },
  })
}

afterEach(() => vi.unstubAllGlobals())

describe('Yahtzee table', () => {
  it('shows both full score sheets when flat', () => {
    const html = renderToStaticMarkup(<Yahtzee players={players} onExit={() => {}} />)
    expect(html.match(/score-sheet--expanded/g)).toHaveLength(1)
    expect(html.match(/score-sheet--condensed/g)).toHaveLength(1)
    expect(html.match(/class="score-sheet-grid"/g)).toHaveLength(2)
    expect(html).not.toContain('score-sheet-summary')
    expect(html).toContain('yahtzee-table--turn-0')
    expect(html).toContain("Ada&#x27;s score sheet")
    expect(html).toContain("Bob&#x27;s score sheet")
  })

  it('keeps the sides in place and unrotated when upright', () => {
    const html = renderToStaticMarkup(<Yahtzee players={players} upright onExit={() => {}} />)
    expect(html).toContain('yahtzee-table--upright')
    expect(html).not.toContain('seat-slot')
    expect(html.indexOf("Ada&#x27;s score sheet")).toBeLessThan(html.indexOf("Bob&#x27;s score sheet"))
    expect(html).toContain('dice-tray--column')
    expect(html.match(/class="score-sheet-grid"/g)).toHaveLength(1)
    expect(html).toContain('score-sheet-summary')
  })

  it('expands the second side after locking in and shows the first player’s actual totals', () => {
    restore(score(select(roll(createGame(players), () => 0.5), 'fours')))
    const html = renderToStaticMarkup(<Yahtzee players={players} upright onExit={() => {}} />)
    expect(html).toContain('yahtzee-table--turn-1')
    expect(html).toContain('<dt>Upper</dt><dd>20</dd>')
    expect(html).toContain('<dt>Lower</dt><dd>0</dd>')
    expect(html.match(/class="score-sheet-grid"/g)).toHaveLength(1)
    const flat = renderToStaticMarkup(<Yahtzee players={players} onExit={() => {}} />)
    expect(flat).toContain('yahtzee-table--turn-1')
    expect(flat.match(/class="score-sheet-grid"/g)).toHaveLength(2)
    expect(flat).not.toContain('score-sheet-summary')
  })

  it('resumes a stored game and makes the open boxes tappable', () => {
    const game: Game = select(roll(createGame(players), () => 0.5), 'fours')
    restore(game)
    const html = renderToStaticMarkup(<Yahtzee players={players} onExit={() => {}} />)
    expect(html).toContain('is-selected')
    expect(html).toContain('yahtzee-roll--accept')
    expect(html).toContain('>Accept</button>')
    expect(html).not.toContain('Lock in')
  })

  it('clears held highlighting and disables dice after the final roll', () => {
    let game = toggleHold(roll(createGame(players), () => 0.5), 0)
    restore(game)
    const before = renderToStaticMarkup(<Yahtzee players={players} onExit={() => {}} />)
    expect(before).toContain('die-button--keep')
    expect(before).toContain('Die 4, held')

    game = roll(roll(game, () => 0), () => 0)
    restore(game)
    const after = renderToStaticMarkup(<Yahtzee players={players} onExit={() => {}} />)
    expect(after).not.toContain('die-button--keep')
    expect(after).not.toContain(', held')
    expect(after).toMatch(/class="die-button"[^>]*disabled=""[^>]*aria-label="Die 4"/)
    expect(after).toContain('Fours</span><strong>4</strong>')
  })

  it('ignores a stored game for different players', () => {
    restore(createGame([{ id: 'x', name: 'Xena' }, { id: 'y', name: 'Yan' }]))
    const html = renderToStaticMarkup(<Yahtzee players={players} onExit={() => {}} />)
    expect(html).not.toContain('Xena')
  })
})
