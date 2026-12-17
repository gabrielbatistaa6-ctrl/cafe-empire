import { cents, type Cents } from './money'

export const GRID = 12
/** Célula de entrada. Nunca pode receber móveis. */
export const DOOR = { x: 6, y: GRID - 1 } as const
export const SAVE_VERSION = 1

export type Rotation = 0 | 1 | 2 | 3

export interface Furniture {
  id: number
  type: string
  x: number
  y: number
  rot: Rotation
}

/** Parte persistente de uma cafeteria. */
export interface Establishment {
  version: typeof SAVE_VERSION
  establishmentId: string
  money: Cents
  served: number
  nextId: number
  furniture: Furniture[]
}

export function newEstablishment(establishmentId = 'local-1'): Establishment {
  const f = (id: number, type: string, x: number, y: number, rot: Rotation = 0): Furniture => ({ id, type, x, y, rot })
  return {
    version: SAVE_VERSION,
    establishmentId,
    money: cents(60000),
    served: 0,
    nextId: 10,
    furniture: [
      f(1, 'counter', 2, 2), f(2, 'counter', 3, 2), f(3, 'espresso', 4, 2),
      f(4, 'table', 6, 6), f(5, 'chair', 5, 6, 3), f(6, 'chair', 7, 6, 1),
      f(7, 'plant', 0, 0), f(8, 'shelf', 7, 0), f(9, 'plant', 11, 0),
    ],
  }
}
