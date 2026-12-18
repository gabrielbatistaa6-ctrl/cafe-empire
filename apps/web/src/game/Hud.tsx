import {
  CATALOG, blockedCells, DOOR, findItem, findPath, formatMoney, machines, priceFor, refundFor, tipPercent, usableSeats, type Category,
} from '@cafe-empire/core'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { controller } from './controller'

const TABS: { id: Category; label: string }[] = [
  { id: 'mesas', label: 'Mesas' },
  { id: 'assentos', label: 'Assentos' },
  { id: 'producao', label: 'Produção' },
  { id: 'decoracao', label: 'Decoração' },
]

export function Hud({ onExit }: { onExit: () => void }) {
  const { est, mode, speed, message } = useSyncExternalStore(controller.subscribe, controller.getSnapshot)
  const [shop, setShop] = useState(false)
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

  const selected = mode.kind === 'selected' ? est.furniture.find((f) => f.id === mode.id) : undefined
  const selectedDef = selected && findItem(selected.type)
  const seatList = usableSeats(est)
  const seats = seatList.length
  const blocked = blockedCells(est.furniture)
  const unreachable = seats > 0 && !seatList.some((s) => findPath(blocked, DOOR, s))
  useEffect(() => { if (mode.kind !== 'idle') setShop(false) }, [mode.kind])
  const hint = message
    || (mode.kind === 'placing' ? `Clique no salão para colocar: ${findItem(mode.type)?.name}` : '')
    || (mode.kind === 'moving' ? 'Clique no novo lugar.' : '')
    || (machines(est) === 0 ? 'Você precisa de um balcão e de uma máquina de café para atender.' : '')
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
        <span>Assentos <b data-testid="seats">{seats}</b></span>
        <span>Máquinas <b>{machines(est)}</b></span>
        <span>Atendidos <b data-testid="served">{est.served}</b></span>
        <span>Café <b>{formatMoney(priceFor(est))}</b></span>
        {tipPercent(est) > 0 && <small>inclui {tipPercent(est)}% de gorjeta</small>}
      </aside>

      {hint && <p className="hint" role="status">{hint}</p>}

      <footer className="dock">
        {shop && (
          <div className="shop">
            <nav>
              {TABS.map((t) => (
                <button key={t.id} aria-pressed={tab === t.id} onClick={() => setTab(t.id)}>{t.label}</button>
              ))}
            </nav>
            <div className="items">
              {CATALOG.filter((i) => i.category === tab).map((i) => (
                <button key={i.id} className="item" data-testid={`buy-${i.id}`} disabled={est.money < i.price}
                  onClick={() => { controller.choose(i.id); setShop(false) }}>
                  <b>{i.name}</b>
                  <small>{i.description}</small>
                  <span>{formatMoney(i.price)}</span>
                </button>
              ))}
            </div>
          </div>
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
              <button className="primary" onClick={() => setShop(!shop)}>{shop ? 'Fechar loja' : 'Loja'}</button>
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
