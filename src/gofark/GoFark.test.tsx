import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import type { Player } from '../players'
import GoFark from './GoFark'
import { CATEGORIES, createGame, roll, score, select } from './round'

const players: Player[] = [
  { id: 'a', name: 'Ada', cash: 100 },
  { id: 'b', name: 'Bob', cash: 100 },
]

function restore(value: unknown) {
  vi.stubGlobal('window', {
    localStorage: { getItem: (key: string) => key === 'cards.goFark' ? JSON.stringify(value) : null },
  })
}

afterEach(() => vi.unstubAllGlobals())

describe('Go Fark table', () => {
  it('shows horizontal dice and a single score table between both players', () => {
    const html = renderToStaticMarkup(<GoFark players={players} onExit={() => {}} />)
    expect(html).toContain('class="dice-tray"')
    expect(html).not.toContain('dice-tray--column')
    expect(html).toContain('Ada</th><th scope="col">Category</th><th scope="col"')
    expect(html).toContain('Bob</th>')
    expect(html).toContain('Upper bonus')
    expect(html).not.toContain('YAHTZEE')
  })

  it('shows legal previews only for the current player and retains claimed scores', () => {
    let game = score(select(roll(createGame(players), () => 0), 'ones'))
    game = roll(game, () => 0)
    restore(game)
    const html = renderToStaticMarkup(<GoFark players={players} onExit={() => {}} />)
    expect(html).toContain('<strong>5</strong>')
    expect(html).toContain('Chance: 5 points')
    expect(html).not.toContain('Ones: 5 points')
    expect(html).not.toContain('Twos: 0 points')
    expect(html).toContain('Bob&#x27;s turn')
  })

  it('announces forfeits with the final dice and resumes persisted play', () => {
    const game = createGame(players)
    game.seats[0].scores = Object.fromEntries(CATEGORIES.filter(category => category !== 'ones').map(category => [category, 1]))
    restore(roll(roll(roll(game, () => 0.9), () => 0.9), () => 0.9))
    const html = renderToStaticMarkup(<GoFark players={players} onExit={() => {}} />)
    expect(html).toContain('Ada forfeited: 6, 6, 6, 6, 6 matched no open category.')
    expect(html).toContain('Bob&#x27;s turn')
  })

  it('ignores a saved game for other players', () => {
    restore(createGame([{ id: 'x', name: 'Xena' }, { id: 'y', name: 'Yan' }]))
    const html = renderToStaticMarkup(<GoFark players={players} onExit={() => {}} />)
    expect(html).not.toContain('Xena')
    expect(html).toContain('Ada')
  })
})
