export type Suit = 'spades' | 'hearts' | 'diamonds' | 'clubs'

type GameBase = {
  id: string
  name: string
  description: string
  minPlayers: number
  maxPlayers: number
  available: boolean
}

export type CardGame = GameBase & { rank: string; suit: Suit }
export type DiceGame = GameBase & { dice: true }
export type CasinoGame = GameBase & { casino: true }
export type Game = CardGame | DiceGame | CasinoGame

export const DICE_SYMBOL = '🎲'
export const CASINO_SYMBOL = '🎰'

export function isDiceGame(game: Game): game is DiceGame {
  return 'dice' in game
}

export function isCasinoGame(game: Game): game is CasinoGame {
  return 'casino' in game
}

export const SUIT_SYMBOLS: Record<Suit, string> = {
  spades: '♠',
  hearts: '♥',
  diamonds: '♦',
  clubs: '♣',
}

export const games: Game[] = [
  {
    id: 'blackjack',
    name: 'Blackjack',
    description: 'Twist or stick to get closest to 21 without going bust.',
    minPlayers: 2,
    maxPlayers: 2,
    rank: 'A',
    suit: 'spades',
    available: true,
  },
  {
    id: 'rummy',
    name: 'Rummy',
    description: 'Draw, discard and lay down sets and runs to go out first.',
    minPlayers: 2,
    maxPlayers: 2,
    rank: 'K',
    suit: 'hearts',
    available: true,
  },
  {
    id: 'cribbage',
    name: 'Cribbage',
    description: 'Peg your way to 121 with fifteens, runs and pairs.',
    minPlayers: 2,
    maxPlayers: 2,
    rank: 'Q',
    suit: 'diamonds',
    available: true,
  },
  {
    id: 'crazy-eights',
    name: 'Crazy Eights',
    description: 'Match suit or rank to go out first — eights change suit, tens are see-through, jacks skip, twos pile up.',
    minPlayers: 2,
    maxPlayers: 2,
    rank: '8',
    suit: 'clubs',
    available: true,
  },
  {
    id: 'roulette',
    name: 'Roulette',
    description: 'Back your numbers with £1, £5 and £10 chips, then spin the wheel.',
    minPlayers: 2,
    maxPlayers: 2,
    casino: true,
    available: true,
  },
  {
    id: 'penny-pusher',
    name: 'Penny Pusher',
    description: 'Launch coins into a three-tier machine and push them over the edge.',
    minPlayers: 2,
    maxPlayers: 2,
    casino: true,
    available: true,
  },
  {
    id: 'yahtzee',
    name: 'Yahtzee',
    description: 'Roll five dice up to three times a turn and chase the best scoring combinations.',
    minPlayers: 2,
    maxPlayers: 2,
    dice: true,
    available: true,
  },
  {
    id: 'go-fark',
    name: 'Go Fark',
    description: 'Race to claim shared dice combinations before your opponent.',
    minPlayers: 2,
    maxPlayers: 2,
    dice: true,
    available: true,
  },
]

export function playerCountLabel(game: Game): string {
  return game.minPlayers === game.maxPlayers
    ? `${game.minPlayers} players`
    : `${game.minPlayers}-${game.maxPlayers} players`
}

export function supportsPlayerCount(game: Game, playerCount: number): boolean {
  return playerCount >= game.minPlayers && playerCount <= game.maxPlayers
}

export function isPlayable(game: Game, playerCount: number): boolean {
  return game.available && supportsPlayerCount(game, playerCount)
}
