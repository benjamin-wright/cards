export type Die = 1 | 2 | 3 | 4 | 5 | 6

export const DIE_FACES: readonly Die[] = [1, 2, 3, 4, 5, 6]

export type Rng = () => number

export function isDie(value: unknown): value is Die {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 6
}

export function isDieList(value: unknown, length?: number): value is Die[] {
  return Array.isArray(value) && (length === undefined || value.length === length) && value.every(isDie)
}

export function rollDie(rng: Rng = Math.random): Die {
  return (Math.floor(rng() * 6) + 1) as Die
}

/** Rolls every die that isn't held (or hasn't been rolled yet), keeping the rest. */
export function rollDice(current: readonly (Die | null)[], held: readonly boolean[], rng: Rng = Math.random): Die[] {
  return current.map((die, index) => (held[index] === true && die !== null ? die : rollDie(rng)))
}
