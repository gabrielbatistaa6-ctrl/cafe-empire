import { findItem, type ItemDef } from './catalog'
import { cents } from './money'
import { DOOR, GRID, type Establishment, type Furniture, type Rotation } from './state'

export type Command =
  | { kind: 'buy'; type: string; x: number; y: number; rot: Rotation }
  | { kind: 'move'; id: number; x: number; y: number; rot: Rotation }
  | { kind: 'sell'; id: number }

export type CommandError = 'item-desconhecido' | 'fora-do-salao' | 'ocupado' | 'porta' | 'sem-dinheiro' | 'nao-encontrado'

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
  state: Establishment,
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
  switch (cmd.kind) {
    case 'buy': {
      const def = findItem(cmd.type)
      if (!def) return { ok: false, error: 'item-desconhecido' }
      const f: Furniture = { id: state.nextId, type: cmd.type, x: cmd.x, y: cmd.y, rot: cmd.rot }
      const error = placementError(state, f)
      if (error) return { ok: false, error }
      if (state.money < def.price) return { ok: false, error: 'sem-dinheiro' }
      return { ok: true, state: { ...state, money: cents(state.money - def.price), nextId: state.nextId + 1, furniture: [...state.furniture, f] } }
    }
    case 'move': {
      const old = state.furniture.find((o) => o.id === cmd.id)
      if (!old) return { ok: false, error: 'nao-encontrado' }
      const f: Furniture = { id: old.id, type: old.type, x: cmd.x, y: cmd.y, rot: cmd.rot }
      const error = placementError(state, f, old.id)
      if (error) return { ok: false, error }
      return { ok: true, state: { ...state, furniture: state.furniture.map((o) => (o.id === old.id ? f : o)) } }
    }
    case 'sell': {
      const old = state.furniture.find((o) => o.id === cmd.id)
      const def = old && findItem(old.type)
      if (!old || !def) return { ok: false, error: 'nao-encontrado' }
      return { ok: true, state: { ...state, money: cents(state.money + refundFor(def)), furniture: state.furniture.filter((o) => o.id !== old.id) } }
    }
  }
}
