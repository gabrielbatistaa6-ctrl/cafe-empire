import { describe, expect, it } from 'vitest'
import {
  advance, applyCommand, INGREDIENTS, newEstablishment, newLive, parseSave, reconcile, STOCK_CAP,
  type Command, type Establishment, type Rotation,
} from './index'

/** Gerador pseudoaleatório simples, só para os testes. */
function rng(seed: number) {
  let x = seed >>> 0 || 1
  return () => {
    x ^= x << 13; x ^= x >>> 17; x ^= x << 5
    return (x >>> 0) / 0x100000000
  }
}

function randomCommand(r: () => number, s: Establishment): Command {
  const pick = <T,>(a: readonly T[]) => a[Math.floor(r() * a.length)]!
  const rot = () => Math.floor(r() * 4) as Rotation
  const cell = () => Math.floor(r() * 14) - 1
  switch (Math.floor(r() * 7)) {
    case 0: return { kind: 'buy', type: pick(['table', 'table-long', 'chair', 'armchair', 'counter', 'espresso', 'display', 'plant', 'lamp', 'shelf', 'nada']), x: cell(), y: cell(), rot: rot() }
    case 1: return { kind: 'move', id: pick(s.furniture)?.id ?? 0, x: cell(), y: cell(), rot: rot() }
    case 2: return { kind: 'sell', id: pick(s.furniture)?.id ?? 0 }
    case 3: return { kind: 'buyStock', ingredient: pick([...INGREDIENTS.map((i) => i.id), 'x']), packs: Math.floor(r() * 12) - 1 }
    case 4: return { kind: 'hire', offer: pick(['barista-1', 'barista-2', 'atendente-1', 'x']) }
    case 5: return { kind: 'fire', id: pick(s.employees)?.id ?? 0 }
    default: return { kind: 'setProduct', product: pick(['espresso', 'cappuccino', 'cake', 'x']), on: r() < 0.7, price: r() < 0.3 ? undefined : Math.floor(r() * 4000) }
  }
}

function invariants(s: Establishment) {
  expect(Number.isSafeInteger(s.money) && s.money >= 0).toBe(true)
  for (const i of INGREDIENTS) {
    const n = s.stock[i.id]!
    expect(Number.isInteger(n) && n >= 0 && n <= STOCK_CAP).toBe(true)
  }
  const ids = [...s.furniture.map((f) => f.id), ...s.employees.map((e) => e.id)]
  expect(new Set(ids).size).toBe(ids.length)
  expect(ids.every((id) => id < s.nextId)).toBe(true)
  expect(s.employees.length).toBeLessThanOrEqual(6)
  expect(new Set(s.employees.map((e) => e.name)).size).toBe(s.employees.length)
  expect(s.history.length).toBeLessThanOrEqual(7)
  for (const v of Object.values(s.today)) expect(Number.isInteger(v) && v >= 0).toBe(true)
}

describe('fuzz: comandos e simulação aleatórios', () => {
  it.each(Array.from({ length: 25 }, (_, i) => i + 1))('semente %i mantém as invariantes e o save válido', (seed) => {
    const r = rng(seed * 7919)
    let s = newEstablishment()
    const live = newLive(seed)
    for (let i = 0; i < 400; i++) {
      const res = applyCommand(s, randomCommand(r, s))
      if (res.ok) { s = res.state; reconcile(s, live) }
      s = advance(s, live, Math.floor(r() * 3000)).state
      invariants(s)
      for (const c of live.customers) expect(Number.isFinite(c.x + c.y)).toBe(true)
      const seats = live.customers.map((c) => c.seatId).filter((id) => id !== null)
      expect(new Set(seats).size).toBe(seats.length)
      expect(parseSave(JSON.stringify(s))).toEqual(s)
    }
  })

  it('contratar e demitir em sequência nunca dá dinheiro', () => {
    let s = newEstablishment()
    const start = s.money
    for (let i = 0; i < 50; i++) {
      for (const offer of ['barista-2', 'atendente-1']) {
        const hired = applyCommand(s, { kind: 'hire', offer })
        if (hired.ok) s = hired.state
      }
      for (const e of s.employees.slice(1)) {
        const fired = applyCommand(s, { kind: 'fire', id: e.id })
        if (fired.ok) s = fired.state
      }
    }
    expect(s.money).toBeLessThan(start)
  })

  it('comprar e vender móvel nunca dá lucro', () => {
    let s = newEstablishment()
    const start = s.money
    for (let i = 0; i < 50; i++) {
      const bought = applyCommand(s, { kind: 'buy', type: 'espresso', x: 9, y: 9, rot: 0 })
      if (!bought.ok) break
      s = bought.state
      const sold = applyCommand(s, { kind: 'sell', id: s.furniture.at(-1)!.id })
      if (sold.ok) s = sold.state
    }
    expect(s.money).toBeLessThanOrEqual(start)
  })
})
