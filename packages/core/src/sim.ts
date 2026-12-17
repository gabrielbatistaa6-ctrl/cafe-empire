import { findItem } from './catalog'
import { cellsOf } from './commands'
import { cents, type Cents } from './money'
import { blockedCells, findPath, type Cell } from './path'
import { DOOR, type Establishment, type Furniture } from './state'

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
  /** Milissegundos restantes na fase atual (espera: paciência; consumo: tempo à mesa). */
  timer: number
  /** Preparo restante do café. */
  brew: number
  happy: boolean
}

export interface Live {
  customers: Customer[]
  rng: number
  nextCustomer: number
  spawnIn: number
  /** Resto de tempo ainda não simulado (passo fixo). */
  carry: number
}

export type SimEvent =
  | { kind: 'paid'; amount: Cents; x: number; y: number }
  | { kind: 'gave-up'; x: number; y: number }

export const STEP_MS = 50
export const COFFEE_PRICE = cents(1200)
export const BREW_MS = 4000
export const DRINK_MS = 7000
export const PATIENCE_MS = 30000
const SPEED = 2.2 // células por segundo
const MAX_CUSTOMERS = 24

export function newLive(seed = 1): Live {
  return { customers: [], rng: seed >>> 0 || 1, nextCustomer: 1, spawnIn: 800, carry: 0 }
}

function random(live: Live): number {
  let x = live.rng
  x ^= x << 13
  x ^= x >>> 17
  x ^= x << 5
  live.rng = x >>> 0
  return live.rng / 0x100000000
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

export function priceFor(est: Establishment): Cents {
  return cents(Math.round((COFFEE_PRICE * (100 + tipPercent(est))) / 100))
}

export function machines(est: Establishment): number {
  if (!est.furniture.some((f) => findItem(f.type)?.role === 'counter')) return 0
  return est.furniture.filter((f) => findItem(f.type)?.role === 'machine').length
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

function trySpawn(est: Establishment, live: Live) {
  if (live.customers.length >= MAX_CUSTOMERS || machines(est) === 0) return
  const taken = new Set(live.customers.map((c) => c.seatId))
  const free = usableSeats(est).filter((s) => !taken.has(s.id))
  const blocked = blockedCells(est.furniture)
  while (free.length) {
    const [seat] = free.splice(Math.floor(random(live) * free.length), 1)
    const path = findPath(blocked, DOOR, seat!)
    if (!path) continue
    live.customers.push({
      id: live.nextCustomer++, look: Math.floor(random(live) * 1000), phase: 'arriving',
      x: DOOR.x, y: DOOR.y, path, seatId: seat!.id, timer: 0, brew: BREW_MS, happy: true,
    })
    return
  }
}

function step(est: Establishment, live: Live, events: SimEvent[]): Establishment {
  const dt = STEP_MS
  live.spawnIn -= dt
  if (live.spawnIn <= 0) {
    trySpawn(est, live)
    live.spawnIn = 2200 + random(live) * 2600
  }

  let brewing = machines(est)
  const done = new Set<number>()
  for (const c of live.customers) {
    switch (c.phase) {
      case 'arriving':
        walk(c, dt)
        if (!c.path.length) { c.phase = 'waiting'; c.timer = PATIENCE_MS }
        break
      case 'waiting':
        // Fila por ordem de chegada: os primeiros ocupam as máquinas livres.
        if (brewing > 0) { brewing--; c.brew -= dt }
        c.timer -= dt
        if (c.brew <= 0) { c.phase = 'drinking'; c.timer = DRINK_MS }
        else if (c.timer <= 0) {
          events.push({ kind: 'gave-up', x: c.x, y: c.y })
          leave(c, blockedCells(est.furniture), false)
        }
        break
      case 'drinking':
        c.timer -= dt
        if (c.timer <= 0) {
          const amount = priceFor(est)
          est = { ...est, money: cents(est.money + amount), served: est.served + 1 }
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
