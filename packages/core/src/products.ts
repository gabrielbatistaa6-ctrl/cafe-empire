import { cents, type Cents } from './money'

export interface Ingredient {
  id: string
  name: string
  /** Unidades por pacote comprado. */
  packSize: number
  packPrice: Cents
}

export const INGREDIENTS: readonly Ingredient[] = [
  { id: 'grain', name: 'Grãos de café', packSize: 20, packPrice: cents(2000) },
  { id: 'milk', name: 'Leite', packSize: 20, packPrice: cents(1600) },
  { id: 'cake', name: 'Bolos', packSize: 6, packPrice: cents(3600) },
]

/** Limite de cada ingrediente em estoque. */
export const STOCK_CAP = 120

export interface Product {
  id: string
  name: string
  basePrice: Cents
  ingredients: Readonly<Record<string, number>>
  brewMs: number
  /** Equipamento ocupado durante o preparo. */
  equipment: 'machine' | 'display'
  /** 'barista': só barista prepara. 'any': qualquer funcionário serve. */
  staff: 'barista' | 'any'
  popularity: number
}

export const PRODUCTS: readonly Product[] = [
  { id: 'espresso', name: 'Café expresso', basePrice: cents(1200), ingredients: { grain: 1 }, brewMs: 4000, equipment: 'machine', staff: 'barista', popularity: 5 },
  { id: 'cappuccino', name: 'Cappuccino', basePrice: cents(1800), ingredients: { grain: 1, milk: 1 }, brewMs: 6000, equipment: 'machine', staff: 'barista', popularity: 3 },
  { id: 'cake', name: 'Fatia de bolo', basePrice: cents(1500), ingredients: { cake: 1 }, brewMs: 1500, equipment: 'display', staff: 'any', popularity: 2 },
]

export const findProduct = (id: string) => PRODUCTS.find((p) => p.id === id)
export const findIngredient = (id: string) => INGREDIENTS.find((i) => i.id === id)

/** Custo de ingredientes de uma unidade, em centavos (arredondado). */
export function unitCost(p: Product): number {
  let total = 0
  for (const [id, qty] of Object.entries(p.ingredients)) {
    const ing = findIngredient(id)
    if (ing) total += (ing.packPrice / ing.packSize) * qty
  }
  return Math.round(total)
}
