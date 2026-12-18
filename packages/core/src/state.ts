import { cents, type Cents } from './money'
import { PRODUCTS, STOCK_CAP } from './products'

export const GRID = 12
/** Célula de entrada. Nunca pode receber móveis. */
export const DOOR = { x: 6, y: GRID - 1 } as const
export const SAVE_VERSION = 2

export type Rotation = 0 | 1 | 2 | 3

export interface Furniture {
  id: number
  type: string
  x: number
  y: number
  rot: Rotation
}

export interface Employee {
  id: number
  /** Id da oferta (cargo, salário e velocidade vêm de `OFFERS`). */
  offer: string
  name: string
}

export interface MenuEntry {
  on: boolean
  price: Cents
}

/** Totais de um dia, em centavos (exceto contagens). */
export interface DayStats {
  revenue: number
  purchases: number
  wages: number
  served: number
  lost: number
}

export interface DayReport extends DayStats {
  day: number
}

/** Parte persistente de uma cafeteria. */
export interface Establishment {
  version: typeof SAVE_VERSION
  establishmentId: string
  money: Cents
  served: number
  /** Contador de ids, compartilhado por móveis e funcionários. */
  nextId: number
  furniture: Furniture[]
  menu: Record<string, MenuEntry>
  stock: Record<string, number>
  employees: Employee[]
  day: number
  today: DayStats
  history: DayReport[]
}

export const emptyDay = (): DayStats => ({ revenue: 0, purchases: 0, wages: 0, served: 0, lost: 0 })

export const defaultMenu = (): Record<string, MenuEntry> =>
  Object.fromEntries(PRODUCTS.map((p) => [p.id, { on: true, price: p.basePrice }]))

export const defaultStock = (): Record<string, number> => ({ grain: 20, milk: 10, cake: 0 })

export function clampStock(n: number) {
  return Math.max(0, Math.min(STOCK_CAP, n))
}

export function newEstablishment(establishmentId = 'local-1'): Establishment {
  const f = (id: number, type: string, x: number, y: number, rot: Rotation = 0): Furniture => ({ id, type, x, y, rot })
  return {
    version: SAVE_VERSION,
    establishmentId,
    money: cents(60000),
    served: 0,
    nextId: 11,
    furniture: [
      f(1, 'counter', 2, 2), f(2, 'counter', 3, 2), f(3, 'espresso', 4, 2),
      f(4, 'table', 6, 6), f(5, 'chair', 5, 6, 3), f(6, 'chair', 7, 6, 1),
      f(7, 'plant', 0, 0), f(8, 'shelf', 7, 0), f(9, 'plant', 11, 0),
    ],
    menu: defaultMenu(),
    stock: defaultStock(),
    employees: [{ id: 10, offer: 'barista-1', name: 'Bia' }],
    day: 1,
    today: emptyDay(),
    history: [],
  }
}
