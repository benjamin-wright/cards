import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import type { Player } from '../players'
import GoFark from './GoFark'
import { CATEGORIES, createGame, forfeit, roll, score, select } from './round'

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
  it('shows a winner popup with final scores when the last category is claimed', () => {
    const game = createGame(players)
    game.seats[0].scores = Object.fromEntries(CATEGORIES.filter(category => category !== 'ones').map(category => [category, 1]))
    const finished = score(select(roll(game, () => 0), 'ones'))
    restore(finished)
    const html = renderToStaticMarkup(<GoFark players={players} onExit={() => {}} />)
    expect(html).toContain('<dialog')
    expect(html).toContain('aria-modal="true"')
    expect(html).toContain('id="go-fark-result-title">Ada wins!')
    expect(html).toContain('Game finished')
    expect(html).toContain('Won by 116 points')
    expect(html).toContain('<dd>116 points</dd>')
    expect(html).toContain('Back to games')
  })

  it('shows a tie popup and no popup while playing', () => {
    const game = createGame(players)
    game.over = true
    game.seats.forEach((seat, playerIndex) => {
      seat.scores = Object.fromEntries(CATEGORIES.filter((_, index) => index % 2 === playerIndex).map(category => [category, 1]))
    })
    restore(game)
    const html = renderToStaticMarkup(<GoFark players={players} onExit={() => {}} />)
    expect(html).toContain('id="go-fark-result-title">It&#x27;s a tie!')
    restore(createGame(players))
    expect(renderToStaticMarkup(<GoFark players={players} onExit={() => {}} />)).not.toContain('<dialog')
  })

  it('shows horizontal dice, category panels and a separate score totals table', () => {
    const html = renderToStaticMarkup(<GoFark players={players} onExit={() => {}} />)
    expect(html).toContain('class="dice-tray"')
    expect(html).not.toContain('dice-tray--column')
    expect(html).toContain('aria-label="Score categories"')
    expect(html).toContain('aria-label="Score totals"')
    expect(html).toContain('Ada</th><th scope="col">Score</th><th scope="col"')
    expect(html).toContain('Bob</th>')
    expect(html).toContain('Upper bonus')
    expect(html).not.toContain('YAHTZEE')
  })

  it('shows legal previews only for the current player and retains claimed scores', () => {
    let game = score(select(roll(createGame(players), () => 0), 'ones'))
    game = roll(game, () => 0)
    restore(game)
    const html = renderToStaticMarkup(<GoFark players={players} onExit={() => {}} />)
    expect(html).toContain('go-fark-panel--side-0 is-claimed')
    expect(html).toContain('Ones, Ada: 5 points')
    expect(html).toContain('Chance: 5 points')
    expect(html).not.toContain('Ones: 5 points')
    expect(html).not.toContain('Twos: 0 points')
    expect(html).toContain('Bob&#x27;s turn')
  })

  it('moves a selected panel to the active player and only offers legal previews', () => {
    const game = select({ ...createGame(players), dice: [5, 5, 1, 2, 3], rolls: 1 }, 'fives')
    restore(game)
    const html = renderToStaticMarkup(<GoFark players={players} onExit={() => {}} />)
    expect(html).toContain('go-fark-panel--side-0 is-selected')
    expect(html).toContain('Fives: 10 points')
    expect(html).not.toContain('Ones: 1 point')
    expect(html).toContain('go-fark-action--accept')
    expect(html).toContain('>Accept</button>')
  })

  it('places the second player’s selected and claimed panels on the right', () => {
    const game = select({ ...createGame(players), turn: 1, dice: [5, 5, 1, 2, 3], rolls: 1 }, 'fives')
    restore(game)
    expect(renderToStaticMarkup(<GoFark players={players} onExit={() => {}} />))
      .toContain('go-fark-panel--side-1 is-selected')
    restore(score(game))
    const html = renderToStaticMarkup(<GoFark players={players} onExit={() => {}} />)
    expect(html).toContain('go-fark-panel--side-1 is-claimed')
    expect(html).toContain('Fives, Bob: 10 points')
  })

  it('restores an obsolete single-die selection without losing scores', () => {
    const game = createGame(players)
    game.seats[0].scores = { chance: 15 }
    restore({ ...game, turn: 1, dice: [5, 1, 2, 3, 4], rolls: 1, selected: 'fives' })
    const html = renderToStaticMarkup(<GoFark players={players} onExit={() => {}} />)
    expect(html).toContain('Chance, Ada: 15 points')
    expect(html).not.toContain('is-selected')
    expect(html).toContain('>Reroll</button>')
  })

  it('announces forfeits with the final dice and resumes persisted play', () => {
    const game = createGame(players)
    game.seats[0].scores = Object.fromEntries(CATEGORIES.filter(category => category !== 'ones').map(category => [category, 1]))
    const final = roll(roll(roll(game, () => 0.9), () => 0.9), () => 0.9)
    restore(final)
    const awaiting = renderToStaticMarkup(<GoFark players={players} onExit={() => {}} />)
    expect(awaiting).toContain('Ada&#x27;s turn')
    expect(awaiting).toContain('No open category matches. Press Forfeit to end your turn.')
    expect(awaiting).toContain('go-fark-action--forfeit')
    expect(awaiting).toContain('>Forfeit</button>')
    expect(awaiting).not.toContain('Ada forfeited')
    restore(forfeit(final))
    const html = renderToStaticMarkup(<GoFark players={players} onExit={() => {}} />)
    expect(html).toContain('Ada forfeited with: 6, 6, 6, 6, 6.')
    expect(html).toContain('Bob&#x27;s turn')
  })

  it('switches from forfeit to accept when a final-roll category is selected', () => {
    const game = roll(roll(roll(createGame(players), () => 0), () => 0), () => 0)
    restore(game)
    expect(renderToStaticMarkup(<GoFark players={players} onExit={() => {}} />)).toContain('go-fark-action--forfeit')
    restore(select(game, 'ones'))
    const html = renderToStaticMarkup(<GoFark players={players} onExit={() => {}} />)
    expect(html).toContain('go-fark-action--accept')
    expect(html).toContain('>Accept</button>')
    expect(html).not.toContain('go-fark-action--forfeit')
  })

  it('ignores a saved game for other players', () => {
    restore(createGame([{ id: 'x', name: 'Xena' }, { id: 'y', name: 'Yan' }]))
    const html = renderToStaticMarkup(<GoFark players={players} onExit={() => {}} />)
    expect(html).not.toContain('Xena')
    expect(html).toContain('Ada')
  })
})
