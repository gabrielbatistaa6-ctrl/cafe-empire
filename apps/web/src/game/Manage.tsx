import {
  cents, findOffer, formatMoney, INGREDIENTS, MAX_STAFF, OFFERS, PRODUCTS, productStatus, STOCK_CAP, unitCost,
  type ProductStatus,
} from '@cafe-empire/core'
import { useState, useSyncExternalStore } from 'react'
import { controller } from './controller'

type Tab = 'menu' | 'stock' | 'staff' | 'report'
const TABS: { id: Tab; label: string }[] = [
  { id: 'menu', label: 'Cardápio' },
  { id: 'stock', label: 'Estoque' },
  { id: 'staff', label: 'Equipe' },
  { id: 'report', label: 'Relatório' },
]

const STATUS: Record<ProductStatus, string> = {
  ok: 'À venda',
  desligado: 'Desligado',
  'sem-equipamento': 'Falta equipamento',
  'sem-equipe': 'Falta funcionário',
  'sem-estoque': 'Falta ingrediente',
}

const signed = (n: number) => formatMoney(cents(n))

export function Manage() {
  const { est } = useSyncExternalStore(controller.subscribe, controller.getSnapshot)
  const [tab, setTab] = useState<Tab>('menu')

  return (
    <div className="shop" data-testid="manage">
      <nav>
        {TABS.map((t) => (
          <button key={t.id} aria-pressed={tab === t.id} onClick={() => setTab(t.id)}>{t.label}</button>
        ))}
      </nav>

      {tab === 'menu' && (
        <div className="rows">
          {PRODUCTS.map((p) => {
            const entry = est.menu[p.id]!
            const status = productStatus(est, p)
            const cost = unitCost(p)
            return (
              <div className="row" key={p.id} data-testid={`menu-${p.id}`}>
                <div>
                  <b>{p.name}</b>
                  <small className={status === 'ok' ? 'good' : 'bad'}>{STATUS[status]}</small>
                  <small>Custo {signed(cost)} · lucro {signed(entry.price - cost)} por unidade</small>
                </div>
                <div className="ctl">
                  <button aria-label={`Baixar preço de ${p.name}`} onClick={() => controller.setProduct(p.id, { price: entry.price - 100 })}>−</button>
                  <span className="price" data-testid={`price-${p.id}`}>{formatMoney(entry.price)}</span>
                  <button aria-label={`Subir preço de ${p.name}`} onClick={() => controller.setProduct(p.id, { price: entry.price + 100 })}>+</button>
                  <button aria-pressed={entry.on} onClick={() => controller.setProduct(p.id, { on: !entry.on })}>{entry.on ? 'Ligado' : 'Desligado'}</button>
                </div>
              </div>
            )
          })}
          <small className="tip">Preço alto afasta clientes; o padrão agrada a todos. Faixa permitida: 50% a 200%.</small>
        </div>
      )}

      {tab === 'stock' && (
        <div className="rows">
          {INGREDIENTS.map((i) => (
            <div className="row" key={i.id}>
              <div>
                <b>{i.name}</b>
                <small data-testid={`stock-${i.id}`}>{est.stock[i.id] ?? 0} em estoque (máx. {STOCK_CAP})</small>
              </div>
              <div className="ctl">
                <button data-testid={`buy-stock-${i.id}`} disabled={est.money < i.packPrice || (est.stock[i.id] ?? 0) + i.packSize > STOCK_CAP}
                  onClick={() => controller.buyStock(i.id)}>
                  Comprar +{i.packSize} · {formatMoney(i.packPrice)}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'staff' && (
        <div className="rows">
          <small className="tip">Equipe {est.employees.length}/{MAX_STAFF}. O salário é pago ao fim de cada dia.</small>
          {est.employees.map((e) => {
            const o = findOffer(e.offer)!
            return (
              <div className="row" key={e.id} data-testid="employee">
                <div>
                  <b>{e.name} · {o.title}</b>
                  <small>Salário {formatMoney(o.wage)}/dia · velocidade {o.speed}x</small>
                </div>
                <div className="ctl"><button onClick={() => controller.fire(e.id)}>Demitir</button></div>
              </div>
            )
          })}
          <b className="sub">Contratar</b>
          {OFFERS.map((o) => (
            <div className="row" key={o.id}>
              <div>
                <b>{o.title}</b>
                <small>{o.description}</small>
                <small>Salário {formatMoney(o.wage)}/dia · taxa {formatMoney(o.fee)}</small>
              </div>
              <div className="ctl">
                <button data-testid={`hire-${o.id}`} disabled={est.money < o.fee || est.employees.length >= MAX_STAFF} onClick={() => controller.hire(o.id)}>
                  Contratar
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'report' && (
        <table className="report" data-testid="report">
          <thead>
            <tr><th>Dia</th><th>Clientes</th><th>Receita</th><th>Compras</th><th>Salários</th><th>Lucro</th></tr>
          </thead>
          <tbody>
            <tr className="today">
              <td>{est.day} (hoje)</td><td>{est.today.served}</td><td>{signed(est.today.revenue)}</td>
              <td>{signed(est.today.purchases)}</td><td>—</td><td>—</td>
            </tr>
            {[...est.history].reverse().map((d) => (
              <tr key={d.day}>
                <td>{d.day}</td><td>{d.served}</td><td>{signed(d.revenue)}</td><td>{signed(d.purchases)}</td>
                <td>{signed(d.wages)}</td><td>{signed(d.revenue - d.purchases - d.wages)}</td>
              </tr>
            ))}
            {!est.history.length && <tr><td colSpan={6} className="empty">O primeiro relatório fecha ao fim do dia.</td></tr>}
          </tbody>
        </table>
      )}
    </div>
  )
}
