import { findItem } from './catalog'
import { placementError } from './commands'
import { cents } from './money'
import { INGREDIENTS, PRODUCTS, STOCK_CAP } from './products'
import { defaultMenu, defaultStock, emptyDay, SAVE_VERSION, type DayReport, type DayStats, type Employee, type Establishment, type Furniture } from './state'
import { findOffer, MAX_STAFF } from './staff'

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v)
const rec = (v: unknown): Record<string, unknown> | null => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null)

function stats(v: unknown): DayStats | null {
  const o = rec(v)
  if (!o) return null
  const out = emptyDay()
  for (const k of Object.keys(out) as (keyof DayStats)[]) {
    if (!isInt(o[k]) || o[k] < 0) return null
    out[k] = o[k]
  }
  return out
}

/** Valida um save vindo de fora (versões 1 e 2). Retorna null se não for confiável. */
export function parseSave(raw: string | null): Establishment | null {
  if (!raw) return null
  let v: unknown
  try { v = JSON.parse(raw) } catch { return null }
  const s = rec(v)
  if (!s || (s.version !== 1 && s.version !== SAVE_VERSION) || typeof s.establishmentId !== 'string') return null
  if (!isInt(s.money) || s.money < 0 || !isInt(s.served) || s.served < 0 || !isInt(s.nextId) || !Array.isArray(s.furniture)) return null

  const ids = new Set<number>()
  const state = { furniture: [] as Furniture[] }
  for (const item of s.furniture as unknown[]) {
    const f = rec(item) as unknown as Furniture | null
    if (!f || !isInt(f.id) || f.id >= s.nextId || ids.has(f.id) || typeof f.type !== 'string' || !findItem(f.type)) return null
    if (placementError(state, f)) return null
    ids.add(f.id)
    state.furniture.push({ id: f.id, type: f.type, x: f.x, y: f.y, rot: f.rot })
  }

  const base = { version: SAVE_VERSION as typeof SAVE_VERSION, establishmentId: s.establishmentId, money: cents(s.money), served: s.served, furniture: state.furniture }

  if (s.version === 1) {
    // Migração: a equipe e o estoque inicial do novo modelo.
    return {
      ...base, nextId: s.nextId + 1, menu: defaultMenu(), stock: defaultStock(),
      employees: [{ id: s.nextId, offer: 'barista-1', name: 'Bia' }], day: 1, today: emptyDay(), history: [],
    }
  }

  const menuIn = rec(s.menu), stockIn = rec(s.stock)
  if (!menuIn || !stockIn || !Array.isArray(s.employees) || s.employees.length > MAX_STAFF || !isInt(s.day) || s.day < 1) return null
  const menu = defaultMenu()
  for (const p of PRODUCTS) {
    const e = rec(menuIn[p.id])
    if (!e || typeof e.on !== 'boolean' || !isInt(e.price) || e.price < p.basePrice / 2 || e.price > p.basePrice * 2) return null
    menu[p.id] = { on: e.on, price: cents(e.price) }
  }
  const stock: Record<string, number> = {}
  for (const i of INGREDIENTS) {
    const n = stockIn[i.id]
    if (!isInt(n) || n < 0 || n > STOCK_CAP) return null
    stock[i.id] = n
  }
  const employees: Employee[] = []
  for (const item of s.employees as unknown[]) {
    const e = rec(item)
    if (!e || !isInt(e.id) || e.id >= s.nextId || ids.has(e.id) || typeof e.offer !== 'string' || !findOffer(e.offer) || typeof e.name !== 'string' || e.name.length > 30) return null
    ids.add(e.id)
    employees.push({ id: e.id, offer: e.offer, name: e.name })
  }
  // Relatórios são só informativos: se estiverem corrompidos, recomeçam vazios.
  const history: DayReport[] = []
  if (Array.isArray(s.history)) {
    for (const item of s.history.slice(-7) as unknown[]) {
      const st = stats(item), d = rec(item)?.day
      if (st && isInt(d)) history.push({ day: d, ...st })
    }
  }
  return { ...base, nextId: s.nextId, menu, stock, employees, day: s.day, today: stats(s.today) ?? emptyDay(), history }
}
