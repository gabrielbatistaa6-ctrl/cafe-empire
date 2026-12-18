import { findItem } from './catalog'
import { placementError } from './commands'
import { SAVE_VERSION, type Establishment, type Furniture } from './state'

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v)

/** Valida um save vindo de fora. Retorna null se não for confiável. */
export function parseSave(raw: string | null): Establishment | null {
  if (!raw) return null
  let v: unknown
  try { v = JSON.parse(raw) } catch { return null }
  if (typeof v !== 'object' || v === null) return null
  const s = v as Record<string, unknown>
  if (s.version !== SAVE_VERSION || typeof s.establishmentId !== 'string') return null
  if (!isInt(s.money) || s.money < 0 || !isInt(s.served) || s.served < 0 || !isInt(s.nextId)) return null
  if (!Array.isArray(s.furniture)) return null
  const state = { ...s, furniture: [] } as unknown as Establishment
  const ids = new Set<number>()
  for (const item of s.furniture as unknown[]) {
    if (typeof item !== 'object' || item === null) return null
    const f = item as Furniture
    if (!isInt(f.id) || f.id >= s.nextId || ids.has(f.id) || typeof f.type !== 'string' || !findItem(f.type)) return null
    if (placementError(state, f)) return null
    ids.add(f.id)
    state.furniture.push({ id: f.id, type: f.type, x: f.x, y: f.y, rot: f.rot })
  }
  return state
}
