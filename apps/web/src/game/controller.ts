import {
  cents, formatMoney, advance, applyCommand, findItem, newEstablishment, newLive, parseSave, placementError, reconcile,
  DAY_MS, type Command, type CommandError, type Establishment, type Live, type Rotation, type SimEvent,
} from '@cafe-empire/core'

// Previews (/pr-N/) e a versão estável dividem a mesma origem: o caminho separa os saves.
const SAVE_KEY = `cafe-empire:save:v1:${window.location.pathname}`

export type Mode =
  | { kind: 'idle' }
  | { kind: 'placing'; type: string; rot: Rotation }
  | { kind: 'selected'; id: number }
  | { kind: 'moving'; id: number; rot: Rotation }

export type VisualEvent = Extract<SimEvent, { x: number }>

export interface Snapshot {
  est: Establishment
  mode: Mode
  speed: number
  message: string
  /** Progresso do dia atual, de 0 a 99. */
  dayPct: number
}

const MESSAGES: Record<CommandError, string> = {
  'item-desconhecido': 'Item desconhecido.',
  'fora-do-salao': 'Fora do salão.',
  ocupado: 'Esse espaço já está ocupado.',
  porta: 'A entrada precisa ficar livre.',
  'sem-dinheiro': 'Dinheiro insuficiente.',
  'nao-encontrado': 'Item não encontrado.',
  'estoque-cheio': 'O estoque não comporta mais disso.',
  'equipe-cheia': 'A equipe já está completa.',
  'preco-invalido': 'Preço fora da faixa permitida (50% a 200%).',
  'quantidade-invalida': 'Quantidade inválida.',
}

function load(): Establishment {
  try {
    const raw = window.localStorage.getItem(SAVE_KEY)
    const parsed = parseSave(raw)
    // Save ilegível (versão ou catálogo diferente): guarda uma cópia antes de recomeçar.
    if (raw && !parsed) window.localStorage.setItem(`${SAVE_KEY}:backup`, raw)
    return parsed ?? newEstablishment()
  } catch {
    return newEstablishment()
  }
}

function persist(est: Establishment) {
  try {
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(est))
  } catch {
    /* navegador sem armazenamento: o jogo continua, só não salva */
  }
}

/** Liga o núcleo à interface (React) e ao desenho (Phaser). Não contém regras. */
export class Controller {
  live: Live = newLive(Math.floor(Math.random() * 0xffffffff))
  events: VisualEvent[] = []
  private snap: Snapshot = { est: load(), mode: { kind: 'idle' }, speed: 1, message: '', dayPct: 0 }
  private listeners = new Set<() => void>()

  subscribe = (fn: () => void) => {
    this.listeners.add(fn)
    return () => void this.listeners.delete(fn)
  }
  getSnapshot = () => this.snap

  private set(patch: Partial<Snapshot>) {
    if (patch.est && patch.est !== this.snap.est) persist(patch.est)
    this.snap = { ...this.snap, ...patch }
    this.listeners.forEach((fn) => fn())
  }

  tick(deltaMs: number) {
    // Limita saltos grandes (aba em segundo plano). Progresso offline chega com o servidor.
    const { state, events } = advance(this.snap.est, this.live, Math.min(deltaMs, 250) * this.snap.speed)
    let message = ''
    for (const e of events) {
      if (e.kind === 'paid' || e.kind === 'gave-up') this.events.push(e)
      else if (e.kind === 'day-end') {
        const r = e.report
        const profit = r.revenue - r.purchases - r.wages
        message = `Dia ${r.day} encerrado: ${r.served} clientes, lucro ${formatMoney(cents(profit))}.`
      } else message = `${e.name} pediu demissão: faltou dinheiro para o salário.`
    }
    const dayPct = Math.min(99, Math.floor((this.live.dayClock / DAY_MS) * 100))
    if (state !== this.snap.est || message || dayPct !== this.snap.dayPct)
      this.set({ est: state, dayPct, ...(message ? { message } : {}) })
  }

  private dispatch(cmd: Command): boolean {
    const r = applyCommand(this.snap.est, cmd)
    if (!r.ok) {
      this.set({ message: MESSAGES[r.error] })
      return false
    }
    reconcile(r.state, this.live)
    this.set({ est: r.state, message: '' })
    return true
  }

  setSpeed = (speed: number) => this.set({ speed })

  buyStock = (ingredient: string, packs = 1) => void this.dispatch({ kind: 'buyStock', ingredient, packs })
  hire = (offer: string) => void this.dispatch({ kind: 'hire', offer })
  fire = (id: number) => void this.dispatch({ kind: 'fire', id })
  setProduct = (product: string, patch: { on?: boolean; price?: number }) =>
    void this.dispatch({ kind: 'setProduct', product, ...patch })
  choose = (type: string) => this.set({ mode: { kind: 'placing', type, rot: 0 }, message: '' })
  cancel = () => this.set({ mode: { kind: 'idle' }, message: '' })

  startMove = () => {
    const m = this.snap.mode
    if (m.kind !== 'selected') return
    const f = this.snap.est.furniture.find((o) => o.id === m.id)
    if (f) this.set({ mode: { kind: 'moving', id: f.id, rot: f.rot }, message: '' })
  }

  rotate = () => {
    const m = this.snap.mode
    if (m.kind === 'placing' || m.kind === 'moving') {
      const type = m.kind === 'placing' ? m.type : this.snap.est.furniture.find((o) => o.id === m.id)?.type
      if (type && findItem(type)?.rotatable) this.set({ mode: { ...m, rot: ((m.rot + 1) % 4) as Rotation } })
    } else if (m.kind === 'selected') {
      const f = this.snap.est.furniture.find((o) => o.id === m.id)
      if (f && findItem(f.type)?.rotatable) this.dispatch({ kind: 'move', id: f.id, x: f.x, y: f.y, rot: ((f.rot + 1) % 4) as Rotation })
    }
  }

  sell = () => {
    const m = this.snap.mode
    if (m.kind === 'selected' && this.dispatch({ kind: 'sell', id: m.id })) this.set({ mode: { kind: 'idle' } })
  }

  ghost(x: number, y: number) {
    const m = this.snap.mode
    const { est } = this.snap
    if (m.kind === 'placing') {
      const f = { type: m.type, x, y, rot: m.rot }
      return { ...f, valid: !placementError(est, f) && est.money >= findItem(m.type)!.price }
    }
    if (m.kind === 'moving') {
      const old = est.furniture.find((o) => o.id === m.id)
      if (!old) return null
      const f = { type: old.type, x, y, rot: m.rot }
      return { ...f, valid: !placementError(est, f, m.id) }
    }
    return null
  }

  clickCell(x: number, y: number, furnitureId: number | null) {
    const m = this.snap.mode
    if (m.kind === 'placing') {
      this.dispatch({ kind: 'buy', type: m.type, x, y, rot: m.rot })
    } else if (m.kind === 'moving') {
      if (this.dispatch({ kind: 'move', id: m.id, x, y, rot: m.rot })) this.set({ mode: { kind: 'selected', id: m.id } })
    } else {
      this.set({ mode: furnitureId === null ? { kind: 'idle' } : { kind: 'selected', id: furnitureId }, message: '' })
    }
  }

  reset = () => {
    this.live = newLive(Math.floor(Math.random() * 0xffffffff))
    this.events = []
    this.set({ est: newEstablishment(), mode: { kind: 'idle' }, speed: 1, message: '' })
  }
}

export const controller = new Controller()
