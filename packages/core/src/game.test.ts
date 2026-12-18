import { describe, expect, it } from 'vitest'
import {
  advance, applyCommand, blockedCells, cents, DAY_MS, DOOR, findPath, machines, newEstablishment, newLive,
  parseSave, priceFor, productStatus, PRODUCTS, reconcile, staffSpots, usableSeats, type Command, type Establishment, type SimEvent,
} from './index'

const run = (s: Establishment, c: Command) => {
  const r = applyCommand(s, c)
  if (!r.ok) throw new Error(r.error)
  return r.state
}
const buy = (type: string, x: number, y: number): Command => ({ kind: 'buy', type, x, y, rot: 0 })

/** Avança até haver ao menos um cliente no salão (no máximo 30 s). */
function untilCustomer(s: Establishment, live: ReturnType<typeof newLive>) {
  for (let t = 0; t < 30_000 && live.customers.length === 0; t += 100) s = advance(s, live, 100).state
  expect(live.customers.length).toBeGreaterThan(0)
  return s
}

/** Simula em quadros de 100 ms e acumula os eventos. */
function play(s: Establishment, seed: number, ms: number) {
  const live = newLive(seed)
  const events: SimEvent[] = []
  for (let t = 0; t < ms; t += 100) {
    const r = advance(s, live, 100)
    s = r.state
    events.push(...r.events)
  }
  return { s, live, events }
}
const paidTotal = (events: SimEvent[]) => events.reduce((n, e) => n + (e.kind === 'paid' ? e.amount : 0), 0)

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
    const id = t.furniture.at(-1)!.id
    expect(run(t, { kind: 'move', id, x: 9, y: 9, rot: 0 }).furniture.at(-1)?.x).toBe(9)
  })
  it('girar muda o espaço ocupado', () => {
    let t = run(s, buy('table-long', 9, 9))
    const id = t.furniture.at(-1)!.id
    t = run(t, buy('plant', 9, 10))
    expect(applyCommand(t, { kind: 'move', id, x: 9, y: 9, rot: 1 })).toEqual({ ok: false, error: 'ocupado' })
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

describe('clientes e pagamento', () => {
  it('clientes completam o ciclo e o saldo sobe exatamente o que foi pago', () => {
    const s = newEstablishment()
    const r = play(s, 7, 60_000)
    expect(r.s.served).toBeGreaterThan(0)
    expect(r.s.money).toBe(s.money + paidTotal(r.events))
    expect(r.s.today.revenue).toBe(paidTotal(r.events))
  })
  it('sem máquina, ninguém entra', () => {
    const s = run(newEstablishment(), { kind: 'sell', id: 3 })
    const r = play(s, 7, 60_000)
    expect(r.s.served).toBe(0)
    expect(r.live.customers).toHaveLength(0)
  })
  it('cadeira longe de mesa não conta como assento', () => {
    expect(usableSeats(run(newEstablishment(), { kind: 'sell', id: 4 }))).toHaveLength(0)
  })
  it('é determinística, independente do tamanho dos quadros', () => {
    const a = play(newEstablishment(), 3, 90_000).s
    let b = newEstablishment()
    const live = newLive(3)
    for (let i = 0; i < 1800; i++) b = advance(b, live, 50).state
    expect(b).toEqual(a)
  })
  it('vender a mesa manda o cliente embora sem pagar', () => {
    const live = newLive(7)
    let s = untilCustomer(newEstablishment(), live)
    s = run(s, { kind: 'sell', id: 4 })
    reconcile(s, live)
    expect(live.customers.every((c) => c.phase === 'leaving' && !c.happy)).toBe(true)
    expect(advance(s, live, 30_000).state.served).toBe(0)
    expect(live.customers).toHaveLength(0)
  })
  it('móvel novo no caminho força rota nova', () => {
    const live = newLive(7)
    let s = untilCustomer(newEstablishment(), live)
    s = run(s, buy('plant', 6, 9))
    reconcile(s, live)
    const blocked = blockedCells(s.furniture)
    for (const c of live.customers) expect(c.path.slice(0, -1).some((p) => blocked.has(p.y * 12 + p.x))).toBe(false)
  })
  it('decoração aumenta o preço pago', () => {
    const s = newEstablishment()
    expect(priceFor(run(s, buy('lamp', 9, 9)), 'espresso')).toBeGreaterThan(priceFor(s, 'espresso'))
  })
})

describe('operação: equipe, estoque e produtos', () => {
  const noStaff = () => run(newEstablishment(), { kind: 'fire', id: 10 })

  it('sem barista o pedido não sai', () => {
    const r = play(noStaff(), 5, 60_000)
    expect(r.s.served).toBe(0)
    expect(r.live.customers).toHaveLength(0)
    expect(productStatus(noStaff(), PRODUCTS[0]!)).toBe('sem-equipe')
  })
  it('sem ingrediente o pedido não sai', () => {
    const s = { ...newEstablishment(), stock: { grain: 0, milk: 0, cake: 0 } }
    const r = play(s, 5, 60_000)
    expect(r.s.served).toBe(0)
    expect(productStatus(s, PRODUCTS[0]!)).toBe('sem-estoque')
  })
  it('cada café consome grãos do estoque', () => {
    const s = newEstablishment()
    const r = play(s, 5, 60_000)
    const used = (s.stock.grain ?? 0) - (r.s.stock.grain ?? 0)
    expect(used).toBeGreaterThanOrEqual(r.s.served)
    expect(r.s.stock.grain).toBeGreaterThanOrEqual(0)
  })
  it('o estoque nunca fica negativo', () => {
    const r = play({ ...newEstablishment(), stock: { grain: 3, milk: 1, cake: 0 } }, 9, 120_000)
    for (const n of Object.values(r.s.stock)) expect(n).toBeGreaterThanOrEqual(0)
  })
  it('bolo exige vitrine; com vitrine e estoque, vende', () => {
    const cake = PRODUCTS.find((p) => p.id === 'cake')!
    let s = { ...newEstablishment(), menu: { ...newEstablishment().menu, espresso: { on: false, price: cents(1200) }, cappuccino: { on: false, price: cents(1800) } } }
    expect(productStatus(s, cake)).toBe('sem-equipamento')
    s = run(s, buy('display', 4, 4))
    s = run(s, { kind: 'buyStock', ingredient: 'cake', packs: 2 })
    expect(productStatus(s, cake)).toBe('ok')
    const r = play(s, 4, 60_000)
    expect(r.s.served).toBeGreaterThan(0)
    expect(r.events.filter((e) => e.kind === 'paid').every((e) => e.kind === 'paid' && e.amount >= cents(1500))).toBe(true)
  })
  it('preço muito acima do padrão afasta os clientes', () => {
    let s = newEstablishment()
    s = run(s, { kind: 'setProduct', product: 'cappuccino', on: false })
    s = run(s, { kind: 'setProduct', product: 'cake', on: false })
    s = run(s, { kind: 'setProduct', product: 'espresso', price: 2400 })
    const r = play(s, 6, 60_000)
    expect(r.s.served).toBe(0)
    expect(r.s.today.lost).toBeGreaterThan(0)
  })
  it('um barista mais rápido atende mais clientes', () => {
    const base = { ...newEstablishment(), stock: { grain: 120, milk: 120, cake: 0 } }
    const crowded = (s: Establishment) => {
      for (const [t, x, y] of [['table', 9, 4], ['chair', 9, 5], ['chair', 10, 4], ['table', 9, 8], ['chair', 9, 9], ['chair', 10, 8], ['espresso', 6, 2], ['espresso', 7, 2]] as const)
        s = run({ ...s, money: cents(500000) }, buy(t, x, y))
      return s
    }
    const slow = play(crowded(base), 11, 150_000).s.served
    const fast = play(crowded(run(run(base, { kind: 'fire', id: 10 }), { kind: 'hire', offer: 'barista-2' })), 11, 150_000).s.served
    expect(machines(crowded(base))).toBe(3)
    expect(fast).toBeGreaterThanOrEqual(slow)
  })
  it('comprar estoque desconta, soma e registra a compra do dia', () => {
    const s = run(newEstablishment(), { kind: 'buyStock', ingredient: 'grain', packs: 2 })
    expect(s.stock.grain).toBe(60)
    expect(s.money).toBe(60000 - 4000)
    expect(s.today.purchases).toBe(4000)
  })
  it.each([
    [{ kind: 'buyStock', ingredient: 'grain', packs: 10 }, 'estoque-cheio'],
    [{ kind: 'buyStock', ingredient: 'grain', packs: 0 }, 'quantidade-invalida'],
    [{ kind: 'buyStock', ingredient: 'ouro', packs: 1 }, 'item-desconhecido'],
    [{ kind: 'hire', offer: 'ninguem' }, 'item-desconhecido'],
    [{ kind: 'fire', id: 999 }, 'nao-encontrado'],
    [{ kind: 'setProduct', product: 'espresso', price: 100 }, 'preco-invalido'],
    [{ kind: 'setProduct', product: 'espresso', price: 1200.5 }, 'preco-invalido'],
  ] as [Command, string][])('recusa %j com %s', (cmd, error) => {
    expect(applyCommand(newEstablishment(), cmd)).toEqual({ ok: false, error })
  })
  it('contratar cobra a taxa e respeita o limite da equipe', () => {
    let s = { ...newEstablishment(), money: cents(1_000_000) }
    s = run(s, { kind: 'hire', offer: 'atendente-1' })
    expect(s.money).toBe(1_000_000 - 3000)
    expect(s.employees).toHaveLength(2)
    for (let i = 0; i < 4; i++) s = run(s, { kind: 'hire', offer: 'atendente-1' })
    expect(applyCommand(s, { kind: 'hire', offer: 'atendente-1' })).toEqual({ ok: false, error: 'equipe-cheia' })
    expect(new Set(s.employees.map((e) => e.id)).size).toBe(6)
    expect(new Set(s.employees.map((e) => e.name)).size).toBe(6)
  })
  it('contratar sem dinheiro é recusado', () => {
    expect(applyCommand({ ...newEstablishment(), money: cents(100) }, { kind: 'hire', offer: 'barista-2' })).toEqual({ ok: false, error: 'sem-dinheiro' })
  })
  it('a equipe aparece ao lado do balcão', () => {
    const spots = staffSpots(newEstablishment())
    expect(spots[0]).toEqual({ x: 2, y: 1 })
  })
})

describe('dia e salários', () => {
  const idle = () => run(newEstablishment(), { kind: 'sell', id: 3 }) // sem máquina: sem receita
  it('no fim do dia paga salários, fecha o relatório e abre o dia seguinte', () => {
    const r = play(idle(), 1, DAY_MS + 200)
    expect(r.s.day).toBe(2)
    expect(r.s.money).toBe(idle().money - 9000)
    expect(r.s.history).toHaveLength(1)
    expect(r.s.history[0]).toMatchObject({ day: 1, wages: 9000, revenue: 0 })
    expect(r.s.today).toEqual({ revenue: 0, purchases: 0, wages: 0, served: 0, lost: 0 })
    expect(r.events.some((e) => e.kind === 'day-end')).toBe(true)
  })
  it('sem dinheiro para o salário, o funcionário pede demissão', () => {
    const r = play({ ...idle(), money: cents(5000) }, 1, DAY_MS + 200)
    expect(r.s.employees).toHaveLength(0)
    expect(r.s.money).toBe(5000)
    expect(r.events).toContainEqual({ kind: 'quit', name: 'Bia' })
  })
  it('o histórico guarda no máximo 7 dias', () => {
    const r = play({ ...idle(), money: cents(10_000_000) }, 1, DAY_MS * 9 + 200)
    expect(r.s.day).toBe(10)
    expect(r.s.history).toHaveLength(7)
    expect(r.s.history[0]?.day).toBe(3)
  })
})

describe('save', () => {
  it('ida e volta', () => {
    let s = run(newEstablishment(), buy('lamp', 9, 9))
    s = run(s, { kind: 'setProduct', product: 'espresso', price: 1500 })
    s = run(s, { kind: 'hire', offer: 'barista-2' })
    s = play(s, 2, 20_000).s
    expect(parseSave(JSON.stringify(s))).toEqual(s)
  })
  it('migra o save da versão 1 dando equipe e estoque iniciais', () => {
    const v1 = {
      version: 1, establishmentId: 'local-1', money: 12345, served: 7, nextId: 10,
      furniture: newEstablishment().furniture,
    }
    const s = parseSave(JSON.stringify(v1))!
    expect(s.version).toBe(2)
    expect(s.money).toBe(12345)
    expect(s.employees).toEqual([{ id: 10, offer: 'barista-1', name: 'Bia' }])
    expect(s.nextId).toBe(11)
    expect(s.stock).toEqual({ grain: 20, milk: 10, cake: 0 })
  })
  it('relatório corrompido não invalida o save', () => {
    const s = { ...newEstablishment(), history: 'lixo', today: 5 }
    const parsed = parseSave(JSON.stringify(s))!
    expect(parsed.history).toEqual([])
    expect(parsed.today.revenue).toBe(0)
  })
  const base = newEstablishment()
  it.each([
    ['null', null], ['vazio', ''], ['texto', 'x'], ['objeto vazio', '{}'],
    ['versão desconhecida', JSON.stringify({ ...base, version: 99 })],
    ['dinheiro negativo', JSON.stringify({ ...base, money: -1 })],
    ['móvel fora do salão', JSON.stringify({ ...base, furniture: [{ id: 1, type: 'table', x: 99, y: 0, rot: 0 }] })],
    ['estoque negativo', JSON.stringify({ ...base, stock: { ...base.stock, grain: -1 } })],
    ['estoque acima do limite', JSON.stringify({ ...base, stock: { ...base.stock, milk: 9999 } })],
    ['preço fora da faixa', JSON.stringify({ ...base, menu: { ...base.menu, espresso: { on: true, price: 1 } } })],
    ['funcionário desconhecido', JSON.stringify({ ...base, employees: [{ id: 10, offer: 'x', name: 'A' }] })],
    ['id repetido entre móvel e funcionário', JSON.stringify({ ...base, employees: [{ id: 1, offer: 'barista-1', name: 'A' }] })],
  ])('recusa %s', (_n, raw) => {
    expect(parseSave(raw as string | null)).toBeNull()
  })
})
