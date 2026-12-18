import { describe, expect, it } from 'vitest'
import {
  advance, applyCommand, blockedCells, cents, DOOR, findPath, machines, newEstablishment,
  newLive, parseSave, priceFor, reconcile, usableSeats, type Command, type Establishment,
} from './index'

const run = (s: Establishment, c: Command) => {
  const r = applyCommand(s, c)
  if (!r.ok) throw new Error(r.error)
  return r.state
}
const buy = (type: string, x: number, y: number): Command => ({ kind: 'buy', type, x, y, rot: 0 })

describe('construção', () => {
  const s = newEstablishment()
  it('comprar desconta o saldo e não muta o estado anterior', () => {
    const next = run(s, buy('table', 9, 9))
    expect(next.money).toBe(s.money - 9000)
    expect(next.furniture).toHaveLength(s.furniture.length + 1)
    expect(s.furniture).toHaveLength(9)
  })
  it.each([
    [buy('table', 6, 6), 'ocupado'],
    [buy('table', -1, 3), 'fora-do-salao'],
    [buy('table-long', 11, 5), 'fora-do-salao'],
    [buy('chair', DOOR.x, DOOR.y), 'porta'],
    [buy('nada', 9, 9), 'item-desconhecido'],
  ])('recusa %j com %s', (cmd, error) => {
    expect(applyCommand(s, cmd)).toEqual({ ok: false, error })
  })
  it('recusa compra sem dinheiro', () => {
    expect(applyCommand({ ...s, money: cents(100) }, buy('table', 9, 9))).toEqual({ ok: false, error: 'sem-dinheiro' })
  })
  it('vender devolve metade', () => {
    expect(run(s, { kind: 'sell', id: 4 }).money).toBe(s.money + 4500)
  })
  it('mover ignora a própria peça na colisão', () => {
    const t = run(s, buy('table-long', 8, 9))
    expect(run(t, { kind: 'move', id: 10, x: 9, y: 9, rot: 0 }).furniture.at(-1)?.x).toBe(9)
  })
  it('girar muda o espaço ocupado', () => {
    let t = run(s, buy('table-long', 9, 9))
    t = run(t, buy('plant', 9, 10))
    expect(applyCommand(t, { kind: 'move', id: 10, x: 9, y: 9, rot: 1 })).toEqual({ ok: false, error: 'ocupado' })
  })
})

describe('caminhos', () => {
  it('contorna móveis', () => {
    const wall = new Set([5 * 12 + 4, 5 * 12 + 5, 5 * 12 + 6])
    const path = findPath(wall, { x: 5, y: 7 }, { x: 5, y: 3 })!
    expect(path.length).toBeGreaterThan(4)
    expect(path.some((c) => wall.has(c.y * 12 + c.x))).toBe(false)
  })
  it('retorna null quando não há passagem', () => {
    const wall = new Set(Array.from({ length: 12 }, (_, x) => 5 * 12 + x))
    expect(findPath(wall, { x: 5, y: 7 }, { x: 5, y: 3 })).toBeNull()
  })
})

describe('clientes', () => {
  it('um cliente completa o ciclo e o saldo sobe', () => {
    const s = newEstablishment()
    const r = advance(s, newLive(7), 60_000)
    expect(r.state.served).toBeGreaterThan(0)
    expect(r.state.money).toBe(s.money + r.state.served * priceFor(s))
  })
  it('sem máquina ou sem balcão, ninguém entra', () => {
    const s = run(newEstablishment(), { kind: 'sell', id: 3 })
    const live = newLive(7)
    expect(advance(s, live, 60_000).state.served).toBe(0)
    expect(live.customers).toHaveLength(0)
    let t = run(newEstablishment(), { kind: 'sell', id: 1 })
    t = run(t, { kind: 'sell', id: 2 })
    expect(machines(t)).toBe(0)
  })
  it('cadeira longe de mesa não conta como assento', () => {
    expect(usableSeats(run(newEstablishment(), { kind: 'sell', id: 4 }))).toHaveLength(0)
  })
  it('é determinística, independente do tamanho dos quadros', () => {
    const a = advance(newEstablishment(), newLive(3), 90_000).state
    let b = newEstablishment()
    const live = newLive(3)
    for (let i = 0; i < 900; i++) b = advance(b, live, 100).state
    expect(b).toEqual(a)
  })
  it('vender a mesa manda o cliente embora sem pagar', () => {
    const live = newLive(7)
    let s = advance(newEstablishment(), live, 2000).state
    expect(live.customers.length).toBeGreaterThan(0)
    s = run(s, { kind: 'sell', id: 4 })
    reconcile(s, live)
    expect(live.customers.every((c) => c.phase === 'leaving' && !c.happy)).toBe(true)
    expect(advance(s, live, 30_000).state.served).toBe(0)
    expect(live.customers).toHaveLength(0)
  })
  it('móvel novo no caminho força rota nova', () => {
    const live = newLive(7)
    let s = advance(newEstablishment(), live, 1000).state
    s = run(s, buy('plant', 6, 9))
    reconcile(s, live)
    const blocked = blockedCells(s.furniture)
    for (const c of live.customers) expect(c.path.slice(0, -1).some((p) => blocked.has(p.y * 12 + p.x))).toBe(false)
  })
  it('decoração aumenta o preço pago', () => {
    const s = newEstablishment()
    expect(priceFor(run(s, buy('lamp', 9, 9)))).toBeGreaterThan(priceFor(s))
  })
})

describe('save', () => {
  it('ida e volta', () => {
    const s = run(newEstablishment(), buy('lamp', 9, 9))
    expect(parseSave(JSON.stringify(s))).toEqual(s)
  })
  it.each([null, '', 'x', '{}', JSON.stringify({ ...newEstablishment(), version: 99 }), JSON.stringify({ ...newEstablishment(), money: -1 }),
    JSON.stringify({ ...newEstablishment(), furniture: [{ id: 1, type: 'table', x: 99, y: 0, rot: 0 }] }),
  ])('recusa %s', (raw) => {
    expect(parseSave(raw)).toBeNull()
  })
})
