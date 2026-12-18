import { findItem } from './catalog'
import { cellsOf } from './commands'
import { cents, type Cents } from './money'
import { blockedCells, findPath, type Cell } from './path'
import { findProduct, PRODUCTS, type Product } from './products'
import { findOffer } from './staff'
import { DOOR, emptyDay, type DayReport, type Establishment, type Furniture } from './state'

export type Phase = 'arriving' | 'waiting' | 'drinking' | 'leaving'

export interface Customer {
  id: number
  look: number
  phase: Phase
  /** Posição contínua em células. */
  x: number
  y: number
  path: Cell[]
  seatId: number | null
  product: string
  /** Milissegundos restantes na fase atual (espera: paciência; consumo: tempo à mesa). */
  timer: number
  /** Preparo restante. */
  brew: number
  /** Já começou a ser preparado (ingredientes consumidos). */
  started: boolean
  happy: boolean
}

export interface Live {
  customers: Customer[]
  rng: number
  nextCustomer: number
  spawnIn: number
  /** Resto de tempo ainda não simulado (passo fixo). */
  carry: number
  /** Tempo decorrido no dia atual. Não é salvo: um dia incompleto recomeça ao carregar. */
  dayClock: number
}

export type SimEvent =
  | { kind: 'paid'; amount: Cents; x: number; y: number }
  | { kind: 'gave-up'; x: number; y: number }
  | { kind: 'day-end'; report: DayReport }
  | { kind: 'quit'; name: string }

export const STEP_MS = 50
export const DAY_MS = 180_000
export const DRINK_MS = 7000
export const PATIENCE_MS = 30000
const SPEED = 2.2 // células por segundo
const MAX_CUSTOMERS = 24

export function newLive(seed = 1): Live {
  return { customers: [], rng: seed >>> 0 || 1, nextCustomer: 1, spawnIn: 800, carry: 0, dayClock: 0 }
}

function random(live: Live): number {
  let x = live.rng
  x ^= x << 13
  x ^= x >>> 17
  x ^= x << 5
  live.rng = x >>> 0
  return live.rng / 0x100000000
}

const count = (est: Establishment, role: string) => est.furniture.filter((f) => findItem(f.type)?.role === role).length
const hasCounter = (est: Establishment) => count(est, 'counter') > 0

/** Máquinas utilizáveis (exigem ao menos um balcão). */
export function machines(est: Establishment): number {
  return hasCounter(est) ? count(est, 'machine') : 0
}

export function displays(est: Establishment): number {
  return hasCounter(est) ? count(est, 'display') : 0
}

function isUsableSeat(est: Establishment, f: Furniture): boolean {
  if (findItem(f.type)?.role !== 'seat') return false
  return est.furniture.some(
    (t) => findItem(t.type)?.role === 'table' && cellsOf(t).some((c) => Math.abs(c.x - f.x) + Math.abs(c.y - f.y) === 1),
  )
}

export function usableSeats(est: Establishment): Furniture[] {
  return est.furniture.filter((f) => isUsableSeat(est, f))
}

export function tipPercent(est: Establishment): number {
  let p = 0
  for (const f of est.furniture) {
    if (findItem(f.type)?.role === 'decor') p += 2
    if (f.type === 'armchair') p += 3
  }
  return Math.min(p, 40)
}

/** Preço pago por um produto, incluindo a gorjeta da decoração. */
export function priceFor(est: Establishment, productId: string): Cents {
  const price = est.menu[productId]?.price ?? 0
  return cents(Math.round((price * (100 + tipPercent(est))) / 100))
}

export type ProductStatus = 'ok' | 'desligado' | 'sem-equipamento' | 'sem-equipe' | 'sem-estoque'

const roleOf = (offerId: string) => findOffer(offerId)?.role ?? 'atendente'
const hasStock = (stock: Readonly<Record<string, number>>, p: Product) =>
  Object.entries(p.ingredients).every(([id, qty]) => (stock[id] ?? 0) >= qty)

export function productStatus(est: Establishment, p: Product): ProductStatus {
  if (!est.menu[p.id]?.on) return 'desligado'
  const equipment = p.equipment === 'machine' ? machines(est) : displays(est)
  if (equipment === 0) return 'sem-equipamento'
  const staffOk = p.staff === 'barista' ? est.employees.some((e) => roleOf(e.offer) === 'barista') : est.employees.length > 0
  if (!staffOk) return 'sem-equipe'
  if (!hasStock(est.stock, p)) return 'sem-estoque'
  return 'ok'
}

/** Células livres ao lado de balcões, máquinas e vitrines, onde a equipe fica (só visual). */
export function staffSpots(est: Establishment): Cell[] {
  const blocked = blockedCells(est.furniture)
  const seen = new Set<number>()
  const out: Cell[] = []
  for (const f of est.furniture) {
    const role = findItem(f.type)?.role
    if (role !== 'counter' && role !== 'machine' && role !== 'display') continue
    for (const c of cellsOf(f))
      for (const [dx, dy] of [[0, -1], [-1, 0], [1, 0], [0, 1]] as const) {
        const x = c.x + dx, y = c.y + dy
        const key = y * 100 + x
        if (x < 0 || y < 0 || x >= 12 || y >= 12 || seen.has(key) || blocked.has(y * 12 + x) || (x === DOOR.x && y === DOOR.y)) continue
        seen.add(key)
        out.push({ x, y })
      }
  }
  return out.sort((a, b) => a.y - b.y || a.x - b.x)
}

function cellOf(c: Customer): Cell {
  return { x: Math.round(c.x), y: Math.round(c.y) }
}

function leave(c: Customer, blocked: Set<number>, happy: boolean) {
  c.phase = 'leaving'
  c.seatId = null
  c.happy = happy
  // Sem caminho até a porta (cliente cercado por móveis): some onde está.
  c.path = findPath(blocked, cellOf(c), DOOR) ?? []
}

/** Deve ser chamado após qualquer mudança nos móveis: recalcula rotas e libera assentos perdidos. */
export function reconcile(est: Establishment, live: Live): void {
  const blocked = blockedCells(est.furniture)
  const seats = new Map(usableSeats(est).map((s) => [s.id, s]))
  for (const c of live.customers) {
    if (c.phase === 'leaving') { leave(c, blocked, c.happy); continue }
    const seat = c.seatId === null ? undefined : seats.get(c.seatId)
    if (!seat) { leave(c, blocked, false); continue }
    if (c.phase === 'arriving') {
      const path = findPath(blocked, cellOf(c), seat)
      if (path) c.path = path
      else leave(c, blocked, false)
    } else {
      c.x = seat.x
      c.y = seat.y
    }
  }
}

function walk(c: Customer, dt: number) {
  let budget = (SPEED * dt) / 1000
  while (budget > 0 && c.path.length) {
    const next = c.path[0]!
    const d = Math.abs(next.x - c.x) + Math.abs(next.y - c.y)
    if (d <= budget) {
      c.x = next.x; c.y = next.y; c.path.shift(); budget -= d
    } else {
      c.x += Math.sign(next.x - c.x) * Math.min(budget, Math.abs(next.x - c.x))
      c.y += Math.sign(next.y - c.y) * Math.min(budget, Math.abs(next.y - c.y))
      budget = 0
    }
  }
}

const addToday = (est: Establishment, patch: Partial<Record<keyof Establishment['today'], number>>): Establishment => ({
  ...est,
  today: Object.fromEntries(
    Object.entries(est.today).map(([k, v]) => [k, v + (patch[k as keyof typeof patch] ?? 0)]),
  ) as Establishment['today'],
})

function trySpawn(est: Establishment, live: Live): Establishment {
  // Sorteios sempre na mesma ordem, para a simulação ser reproduzível.
  const maxMul = 0.9 + random(live) * 0.8
  if (live.customers.length >= MAX_CUSTOMERS) return est
  const sellable = PRODUCTS.filter((p) => productStatus(est, p) === 'ok')
  if (!sellable.length) return est
  const affordable = sellable.filter((p) => (est.menu[p.id]?.price ?? 0) <= p.basePrice * maxMul)
  if (!affordable.length) return addToday(est, { lost: 1 })

  const taken = new Set(live.customers.map((c) => c.seatId))
  const free = usableSeats(est).filter((s) => !taken.has(s.id))
  const blocked = blockedCells(est.furniture)
  while (free.length) {
    const [seat] = free.splice(Math.floor(random(live) * free.length), 1)
    const path = findPath(blocked, DOOR, seat!)
    if (!path) continue
    let pick = random(live) * affordable.reduce((s, p) => s + p.popularity, 0)
    const product = affordable.find((p) => (pick -= p.popularity) < 0) ?? affordable[0]!
    live.customers.push({
      id: live.nextCustomer++, look: Math.floor(random(live) * 1000), phase: 'arriving',
      x: DOOR.x, y: DOOR.y, path, seatId: seat!.id, product: product.id, timer: 0,
      brew: product.brewMs, started: false, happy: true,
    })
    return est
  }
  return est
}

/** Distribui equipe e equipamentos entre os clientes que aguardam, por ordem de chegada. */
function work(est: Establishment, live: Live): Establishment {
  const waiting = live.customers
    .filter((c) => c.phase === 'waiting')
    .sort((a, b) => Number(b.started) - Number(a.started) || a.id - b.id)
  if (!waiting.length) return est
  const staff = est.employees
    .map((e) => ({ role: roleOf(e.offer), speed: findOffer(e.offer)?.speed ?? 1, used: false }))
    .sort((a, b) => b.speed - a.speed)
  let machinesLeft = machines(est)
  let displayLeft = displays(est) * 2
  let stock = est.stock
  for (const c of waiting) {
    const p = findProduct(c.product)
    if (!p || (p.equipment === 'machine' ? machinesLeft : displayLeft) <= 0) continue
    const s = p.staff === 'barista'
      ? staff.find((x) => !x.used && x.role === 'barista')
      : (staff.find((x) => !x.used && x.role === 'atendente') ?? staff.find((x) => !x.used))
    if (!s) continue
    if (!c.started) {
      if (!hasStock(stock, p)) continue
      stock = { ...stock }
      for (const [id, qty] of Object.entries(p.ingredients)) stock[id] = (stock[id] ?? 0) - qty
      c.started = true
    }
    s.used = true
    if (p.equipment === 'machine') machinesLeft--
    else displayLeft--
    c.brew -= STEP_MS * s.speed
  }
  return stock === est.stock ? est : { ...est, stock }
}

function endDay(est: Establishment, events: SimEvent[]): Establishment {
  let money: number = est.money
  let wages = 0
  const employees = []
  for (const e of est.employees) {
    const wage = findOffer(e.offer)?.wage ?? 0
    if (money >= wage) { money -= wage; wages += wage; employees.push(e) }
    else events.push({ kind: 'quit', name: e.name })
  }
  const report: DayReport = { day: est.day, ...est.today, wages: est.today.wages + wages }
  events.push({ kind: 'day-end', report })
  return {
    ...est, money: cents(money), employees, day: est.day + 1, today: emptyDay(),
    history: [...est.history, report].slice(-7),
  }
}

function step(est: Establishment, live: Live, events: SimEvent[]): Establishment {
  const dt = STEP_MS
  live.spawnIn -= dt
  if (live.spawnIn <= 0) {
    est = trySpawn(est, live)
    live.spawnIn = 2200 + random(live) * 2600
  }
  est = work(est, live)

  const done = new Set<number>()
  for (const c of live.customers) {
    switch (c.phase) {
      case 'arriving':
        walk(c, dt)
        if (!c.path.length) { c.phase = 'waiting'; c.timer = PATIENCE_MS }
        break
      case 'waiting':
        c.timer -= dt
        if (c.brew <= 0) { c.phase = 'drinking'; c.timer = DRINK_MS }
        else if (c.timer <= 0) {
          events.push({ kind: 'gave-up', x: c.x, y: c.y })
          est = addToday(est, { lost: 1 })
          leave(c, blockedCells(est.furniture), false)
        }
        break
      case 'drinking':
        c.timer -= dt
        if (c.timer <= 0) {
          const amount = priceFor(est, c.product)
          est = addToday({ ...est, money: cents(est.money + amount), served: est.served + 1 }, { revenue: amount, served: 1 })
          events.push({ kind: 'paid', amount, x: c.x, y: c.y })
          leave(c, blockedCells(est.furniture), true)
        }
        break
      case 'leaving':
        walk(c, dt)
        if (!c.path.length) done.add(c.id)
        break
    }
  }
  if (done.size) live.customers = live.customers.filter((c) => !done.has(c.id))

  live.dayClock += dt
  if (live.dayClock >= DAY_MS) {
    live.dayClock -= DAY_MS
    est = endDay(est, events)
  }
  return est
}

/**
 * Avança a simulação em passos fixos. `live` é mutado; o estabelecimento é devolvido
 * (mesma referência se nada persistente mudou). Não lê relógio: o tempo vem de fora.
 */
export function advance(est: Establishment, live: Live, elapsedMs: number): { state: Establishment; events: SimEvent[] } {
  const events: SimEvent[] = []
  live.carry += elapsedMs
  while (live.carry >= STEP_MS) {
    live.carry -= STEP_MS
    est = step(est, live, events)
  }
  return { state: est, events }
}
