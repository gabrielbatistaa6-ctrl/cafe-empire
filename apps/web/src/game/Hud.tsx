import {
  CATALOG, blockedCells, DOOR, findItem, findPath, formatMoney, machines, PRODUCTS, productStatus, refundFor,
  tipPercent, usableSeats, type Category,
} from '@cafe-empire/core'
import { lazy, Suspense, useEffect, useState, useSyncExternalStore } from 'react'
import { controller } from './controller'

const Manage = lazy(() => import('./Manage').then((m) => ({ default: m.Manage })))

const TABS: { id: Category; label: string }[] = [
  { id: 'mesas', label: 'Mesas' },
  { id: 'assentos', label: 'Assentos' },
  { id: 'producao', label: 'Produção' },
  { id: 'decoracao', label: 'Decoração' },
]

export function Hud({ onExit }: { onExit: () => void }) {
  const { est, mode, speed, message, dayPct } = useSyncExternalStore(controller.subscribe, controller.getSnapshot)
  const [open, setOpen] = useState<null | 'shop' | 'manage'>(null)
  const [tab, setTab] = useState<Category>('mesas')
  const [confirmReset, setConfirmReset] = useState(false)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') controller.cancel()
      if (e.key.toLowerCase() === 'r' && !e.repeat && !e.ctrlKey && !e.metaKey) controller.rotate()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  useEffect(() => { if (mode.kind !== 'idle') setOpen(null) }, [mode.kind])

  const selected = mode.kind === 'selected' ? est.furniture.find((f) => f.id === mode.id) : undefined
  const selectedDef = selected && findItem(selected.type)
  const seatList = usableSeats(est)
  const seats = seatList.length
  const blocked = blockedCells(est.furniture)
  const unreachable = seats > 0 && !seatList.some((s) => findPath(blocked, DOOR, s))
  const statuses = PRODUCTS.map((p) => productStatus(est, p))
  const anySelling = statuses.includes('ok')
  const sellingHint = anySelling ? ''
    : statuses.includes('sem-equipe') ? 'Ninguém para preparar os pedidos: contrate alguém em Gestão → Equipe.'
    : statuses.includes('sem-estoque') ? 'Faltam ingredientes: compre em Gestão → Estoque.'
    : statuses.includes('sem-equipamento') ? 'Você precisa de um balcão e de uma máquina de café para atender.'
    : 'Nenhum produto está ligado no cardápio.'
  const hint = message
    || (mode.kind === 'placing' ? `Clique no salão para colocar: ${findItem(mode.type)?.name}` : '')
    || (mode.kind === 'moving' ? 'Clique no novo lugar.' : '')
    || sellingHint
    || (unreachable ? 'Nenhum assento está acessível pela entrada. Abra caminho.' : '')
    || (seats === 0 ? 'Coloque uma cadeira ao lado de uma mesa para receber clientes.' : '')

  return (
    <>
      <header className="hud">
        <button className="ghost" onClick={() => { controller.cancel(); onExit() }}>Voltar</button>
        <div className="speed" role="group" aria-label="Velocidade">
          {[0, 1, 2, 3].map((s) => (
            <button key={s} aria-pressed={speed === s} onClick={() => controller.setSpeed(s)}>
              {s === 0 ? 'Pausa' : `${s}x`}
            </button>
          ))}
        </div>
        <span className="money" data-testid="money">{formatMoney(est.money)}</span>
      </header>

      <aside className="stats">
        <span>Dia <b data-testid="day">{est.day}</b> <i className="bar" aria-hidden="true"><i style={{ width: `${dayPct}%` }} /></i></span>
        <span>Assentos <b data-testid="seats">{seats}</b></span>
        <span>Máquinas <b>{machines(est)}</b></span>
        <span>Equipe <b data-testid="staff">{est.employees.length}</b></span>
        <span>Atendidos <b data-testid="served">{est.served}</b></span>
        {tipPercent(est) > 0 && <small>decoração: +{tipPercent(est)}% de gorjeta</small>}
      </aside>

      {hint && <p className="hint" role="status">{hint}</p>}

      <footer className="dock">
        {open === 'shop' && (
          <div className="shop">
            <nav>
              {TABS.map((t) => (
                <button key={t.id} aria-pressed={tab === t.id} onClick={() => setTab(t.id)}>{t.label}</button>
              ))}
            </nav>
            <div className="items">
              {CATALOG.filter((i) => i.category === tab).map((i) => (
                <button key={i.id} className="item" data-testid={`buy-${i.id}`} disabled={est.money < i.price}
                  onClick={() => { controller.choose(i.id); setOpen(null) }}>
                  <b>{i.name}</b>
                  <small>{i.description}</small>
                  <span>{formatMoney(i.price)}</span>
                </button>
              ))}
            </div>
          </div>
        )}
        {open === 'manage' && (
          <Suspense fallback={null}><Manage /></Suspense>
        )}
        <div className="actions">
          {mode.kind === 'placing' || mode.kind === 'moving' ? (
            <>
              <button onClick={controller.rotate}>Girar (R)</button>
              <button onClick={controller.cancel}>{mode.kind === 'placing' ? 'Concluir' : 'Cancelar'}</button>
            </>
          ) : selected && selectedDef ? (
            <>
              <span className="name">{selectedDef.name}</span>
              <button onClick={controller.startMove}>Mover</button>
              {selectedDef.rotatable && <button onClick={controller.rotate}>Girar (R)</button>}
              <button onClick={controller.sell}>Vender +{formatMoney(refundFor(selectedDef))}</button>
              <button onClick={controller.cancel}>Fechar</button>
            </>
          ) : (
            <>
              <button className="primary" onClick={() => setOpen(open === 'shop' ? null : 'shop')}>{open === 'shop' ? 'Fechar loja' : 'Loja'}</button>
              <button className="primary" onClick={() => setOpen(open === 'manage' ? null : 'manage')}>{open === 'manage' ? 'Fechar gestão' : 'Gestão'}</button>
              {confirmReset ? (
                <>
                  <span className="name">Apagar sua cafeteria e começar de novo?</span>
                  <button onClick={() => { controller.reset(); setConfirmReset(false) }}>Sim, recomeçar</button>
                  <button onClick={() => setConfirmReset(false)}>Não</button>
                </>
              ) : (
                <button onClick={() => setConfirmReset(true)}>Recomeçar</button>
              )}
            </>
          )}
        </div>
      </footer>
    </>
  )
}
