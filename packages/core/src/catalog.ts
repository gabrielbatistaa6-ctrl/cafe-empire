import { cents, type Cents } from './money'

export type Category = 'mesas' | 'assentos' | 'producao' | 'decoracao'
export type Role = 'table' | 'seat' | 'counter' | 'machine' | 'display' | 'decor'

export interface ItemDef {
  id: string
  name: string
  category: Category
  role: Role
  price: Cents
  /** Espaço ocupado em células, na rotação 0. */
  w: number
  h: number
  rotatable: boolean
  description: string
}

const item = (d: Omit<ItemDef, 'price'> & { price: number }): ItemDef => ({ ...d, price: cents(d.price) })

export const CATALOG: readonly ItemDef[] = [
  item({ id: 'table', name: 'Mesa redonda', category: 'mesas', role: 'table', price: 9000, w: 1, h: 1, rotatable: false, description: 'Encoste assentos nela.' }),
  item({ id: 'table-long', name: 'Mesa dupla', category: 'mesas', role: 'table', price: 16000, w: 2, h: 1, rotatable: true, description: 'Cabe mais gente em volta.' }),
  item({ id: 'chair', name: 'Cadeira', category: 'assentos', role: 'seat', price: 4000, w: 1, h: 1, rotatable: true, description: 'Precisa estar ao lado de uma mesa.' }),
  item({ id: 'armchair', name: 'Poltrona', category: 'assentos', role: 'seat', price: 11000, w: 1, h: 1, rotatable: true, description: 'Assento confortável. Ao lado de uma mesa.' }),
  item({ id: 'counter', name: 'Balcão', category: 'producao', role: 'counter', price: 12000, w: 1, h: 1, rotatable: true, description: 'É preciso ter ao menos um para atender.' }),
  item({ id: 'espresso', name: 'Máquina de café', category: 'producao', role: 'machine', price: 35000, w: 1, h: 1, rotatable: true, description: 'Cada máquina prepara um café por vez.' }),
  item({ id: 'display', name: 'Vitrine de bolos', category: 'producao', role: 'display', price: 20000, w: 1, h: 1, rotatable: true, description: 'Necessária para vender bolos.' }),
  item({ id: 'plant', name: 'Planta', category: 'decoracao', role: 'decor', price: 3000, w: 1, h: 1, rotatable: false, description: '+2% de gorjeta.' }),
  item({ id: 'lamp', name: 'Luminária', category: 'decoracao', role: 'decor', price: 5500, w: 1, h: 1, rotatable: false, description: '+2% de gorjeta.' }),
  item({ id: 'shelf', name: 'Estante', category: 'decoracao', role: 'decor', price: 7500, w: 1, h: 1, rotatable: true, description: '+2% de gorjeta.' }),
]

export function findItem(id: string): ItemDef | undefined {
  return CATALOG.find((i) => i.id === id)
}
