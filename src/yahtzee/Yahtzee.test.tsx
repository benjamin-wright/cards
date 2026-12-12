import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import type { Player } from '../players'
import Yahtzee from './Yahtzee'
import { createGame, roll, select, type Game } from './round'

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
  it('shows both sheets, expanding only the active player', () => {
    const html = renderToStaticMarkup(<Yahtzee players={players} onExit={() => {}} />)
    expect(html.match(/score-sheet--expanded/g)).toHaveLength(1)
    expect(html.match(/score-sheet--condensed/g)).toHaveLength(1)
    expect(html).toContain("Ada&#x27;s score sheet")
    expect(html).toContain("Bob&#x27;s score sheet")
  })

  it('stacks unrotated sheets with the active player last when upright', () => {
    const html = renderToStaticMarkup(<Yahtzee players={players} upright onExit={() => {}} />)
    expect(html).toContain('yahtzee-table--upright')
    expect(html).not.toContain('seat-slot')
    expect(html.indexOf("Bob&#x27;s score sheet")).toBeLessThan(html.indexOf("Ada&#x27;s score sheet"))
  })

  it('resumes a stored game and makes the open boxes tappable', () => {
    const game: Game = select(roll(createGame(players), () => 0.5), 'fours')
    restore(game)
    const html = renderToStaticMarkup(<Yahtzee players={players} onExit={() => {}} />)
    expect(html).toContain('is-selected')
    expect(html).toContain('Reroll')
  })

  it('ignores a stored game for different players', () => {
    restore(createGame([{ id: 'x', name: 'Xena' }, { id: 'y', name: 'Yan' }]))
    const html = renderToStaticMarkup(<Yahtzee players={players} onExit={() => {}} />)
    expect(html).not.toContain('Xena')
  })
})
