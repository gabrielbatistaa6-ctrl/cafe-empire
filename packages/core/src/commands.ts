import { findItem, type ItemDef } from './catalog'
import { cents } from './money'
import { findIngredient, findProduct, STOCK_CAP } from './products'
import { DOOR, GRID, type Establishment, type Furniture, type Rotation } from './state'
import { findOffer, MAX_STAFF, NAMES } from './staff'

export type Command =
  | { kind: 'buy'; type: string; x: number; y: number; rot: Rotation }
  | { kind: 'move'; id: number; x: number; y: number; rot: Rotation }
  | { kind: 'sell'; id: number }
  | { kind: 'buyStock'; ingredient: string; packs: number }
  | { kind: 'hire'; offer: string }
  | { kind: 'fire'; id: number }
  | { kind: 'setProduct'; product: string; on?: boolean; price?: number }

export type CommandError =
  | 'item-desconhecido' | 'fora-do-salao' | 'ocupado' | 'porta' | 'sem-dinheiro' | 'nao-encontrado'
  | 'estoque-cheio' | 'equipe-cheia' | 'preco-invalido' | 'quantidade-invalida'

export type CommandResult =
  | { ok: true; state: Establishment }
  | { ok: false; error: CommandError }

export function footprint(def: ItemDef, rot: Rotation): { w: number; h: number } {
  return rot % 2 ? { w: def.h, h: def.w } : { w: def.w, h: def.h }
}

export function cellsOf(f: Pick<Furniture, 'type' | 'x' | 'y' | 'rot'>): { x: number; y: number }[] {
  const def = findItem(f.type)
  if (!def) return []
  const { w, h } = footprint(def, f.rot)
  const out = []
  for (let dx = 0; dx < w; dx++) for (let dy = 0; dy < h; dy++) out.push({ x: f.x + dx, y: f.y + dy })
  return out
}

export function placementError(
  state: Pick<Establishment, 'furniture'>,
  f: Pick<Furniture, 'type' | 'x' | 'y' | 'rot'>,
  ignoreId?: number,
): CommandError | null {
  if (!findItem(f.type)) return 'item-desconhecido'
  if (!Number.isInteger(f.x) || !Number.isInteger(f.y) || ![0, 1, 2, 3].includes(f.rot)) return 'fora-do-salao'
  const cells = cellsOf(f)
  if (cells.some((c) => c.x < 0 || c.y < 0 || c.x >= GRID || c.y >= GRID)) return 'fora-do-salao'
  if (cells.some((c) => c.x === DOOR.x && c.y === DOOR.y)) return 'porta'
  const taken = new Set(
    state.furniture.filter((o) => o.id !== ignoreId).flatMap((o) => cellsOf(o).map((c) => `${c.x},${c.y}`)),
  )
  return cells.some((c) => taken.has(`${c.x},${c.y}`)) ? 'ocupado' : null
}

/** Valor devolvido ao vender: metade do preço. */
export function refundFor(def: ItemDef) {
  return cents(Math.floor(def.price / 2))
}

export function applyCommand(state: Establishment, cmd: Command): CommandResult {
  const ok = (s: Establishment): CommandResult => ({ ok: true, state: s })
  const fail = (error: CommandError): CommandResult => ({ ok: false, error })
  switch (cmd.kind) {
    case 'buy': {
      const def = findItem(cmd.type)
      if (!def) return fail('item-desconhecido')
      const f: Furniture = { id: state.nextId, type: cmd.type, x: cmd.x, y: cmd.y, rot: cmd.rot }
      const error = placementError(state, f)
      if (error) return fail(error)
      if (state.money < def.price) return fail('sem-dinheiro')
      return ok({ ...state, money: cents(state.money - def.price), nextId: state.nextId + 1, furniture: [...state.furniture, f] })
    }
    case 'move': {
      const old = state.furniture.find((o) => o.id === cmd.id)
      if (!old) return fail('nao-encontrado')
      const f: Furniture = { id: old.id, type: old.type, x: cmd.x, y: cmd.y, rot: cmd.rot }
      const error = placementError(state, f, old.id)
      if (error) return fail(error)
      return ok({ ...state, furniture: state.furniture.map((o) => (o.id === old.id ? f : o)) })
    }
    case 'sell': {
      const old = state.furniture.find((o) => o.id === cmd.id)
      const def = old && findItem(old.type)
      if (!old || !def) return fail('nao-encontrado')
      return ok({ ...state, money: cents(state.money + refundFor(def)), furniture: state.furniture.filter((o) => o.id !== old.id) })
    }
    case 'buyStock': {
      const ing = findIngredient(cmd.ingredient)
      if (!ing) return fail('item-desconhecido')
      if (!Number.isInteger(cmd.packs) || cmd.packs < 1 || cmd.packs > 100) return fail('quantidade-invalida')
      const have = state.stock[ing.id] ?? 0
      if (have + cmd.packs * ing.packSize > STOCK_CAP) return fail('estoque-cheio')
      const cost = ing.packPrice * cmd.packs
      if (state.money < cost) return fail('sem-dinheiro')
      return ok({
        ...state,
        money: cents(state.money - cost),
        stock: { ...state.stock, [ing.id]: have + cmd.packs * ing.packSize },
        today: { ...state.today, purchases: state.today.purchases + cost },
      })
    }
    case 'hire': {
      const offer = findOffer(cmd.offer)
      if (!offer) return fail('item-desconhecido')
      if (state.employees.length >= MAX_STAFF) return fail('equipe-cheia')
      if (state.money < offer.fee) return fail('sem-dinheiro')
      const id = state.nextId
      // Primeiro nome livre a partir de uma posição que varia com o id.
      const taken = new Set(state.employees.map((e) => e.name))
      const name = Array.from({ length: NAMES.length }, (_, i) => NAMES[(id + i) % NAMES.length]!).find((n) => !taken.has(n)) ?? `Func. ${id}`
      return ok({
        ...state,
        money: cents(state.money - offer.fee),
        nextId: id + 1,
        employees: [...state.employees, { id, offer: offer.id, name }],
        today: { ...state.today, purchases: state.today.purchases + offer.fee },
      })
    }
    case 'fire': {
      if (!state.employees.some((e) => e.id === cmd.id)) return fail('nao-encontrado')
      return ok({ ...state, employees: state.employees.filter((e) => e.id !== cmd.id) })
    }
    case 'setProduct': {
      const p = findProduct(cmd.product)
      const cur = state.menu[cmd.product]
      if (!p || !cur) return fail('item-desconhecido')
      const price = cmd.price ?? cur.price
      if (!Number.isInteger(price) || price < p.basePrice / 2 || price > p.basePrice * 2) return fail('preco-invalido')
      return ok({ ...state, menu: { ...state.menu, [p.id]: { on: cmd.on ?? cur.on, price: cents(price) } } })
    }
  }
}
