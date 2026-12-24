'use client'
// Portfolio → Overview: the holdings that moved most today, for the whole fund
// or one sector. Sort by Today to see only the top gainers, or only the losers.
import { useMemo, useState } from 'react'
import { ChartLine } from 'lucide-react'
import { money } from '@/lib/format'
import { PORTFOLIO_LEVEL } from '@/lib/portfolio'
import { Tick, usePortfolio } from './LivePortfolio'
import { StockLogo } from './StockLogo'
import { SortHead, sorted, useSort } from './sort'
import { Card, Delta, EmptyState } from './ui'

/** Level with the headlines beside it. */
const TOP = 8
const sectorOf = (p: { sector: string | null }) => p.sector ?? PORTFOLIO_LEVEL

export function MoversCard() {
  const portfolio = usePortfolio()
  const [sector, setSector] = useState('')
  const { sort, toggle } = useSort<'name' | 'price' | 'today' | 'weight'>()
  const moved = portfolio.positions.filter(p => p.dayChangePct !== null)
  const sectors = useMemo(() => [...new Set(portfolio.positions.filter(p => p.ticker).map(sectorOf))]
    .sort((a, b) => Number(a === PORTFOLIO_LEVEL) - Number(b === PORTFOLIO_LEVEL) || a.localeCompare(b)), [portfolio.positions])
  const pool = moved.filter(p => !sector || sectorOf(p) === sector).sort((a, b) => Math.abs(b.dayChangePct!) - Math.abs(a.dayChangePct!))
  // Name, price and weight reorder the biggest moves; Today picks the gainers or the losers.
  const only = sort?.key !== 'today' ? null : sort.asc ? 'losers' : 'gainers'
  const list = only ? pool.filter(p => (only === 'gainers' ? p.dayChangePct! > 0 : p.dayChangePct! < 0)) : pool
  const rows = sorted(list.slice(0, TOP), sort, (p, key) => (key === 'name' ? p.ticker : key === 'price' ? p.price : key === 'weight' ? p.weight : p.dayChangePct))

  return (
    <Card
      title={only ? `Top ${only} today` : 'Biggest movers today'}
      actions={
        <select className="ui-select ui-select-sm" aria-label="Movers for sector" value={sector} onChange={e => setSector(e.target.value)}>
          <option value="">All sectors</option>
          {sectors.map(s => <option key={s} value={s}>{s}</option>)}
        </select>
      }
      tight
    >
      {rows.length === 0 && pool.length > 0 ? (
        <EmptyState title={`No ${only} today`} action={<button type="button" className="ui-btn ui-btn-secondary" onClick={() => toggle('today', true)}>{only === 'losers' ? 'Show every move' : 'Show losers'}</button>} />
      ) : rows.length === 0 ? (
        <EmptyState icon={<ChartLine size={20} />} title="No price moves right now">
          {portfolio.positions.length > 0 ? 'They appear once live prices are in.' : 'Holdings appear after they are updated from Fidelity.'}
        </EmptyState>
      ) : (
        <div className="ui-table-wrap">
          <table className="ui-table movers">
            <thead>
              <tr>
                <SortHead id="name" label="Holding" sort={sort} onSort={toggle} />
                <SortHead id="price" label="Price" numeric sort={sort} onSort={toggle} />
                <SortHead id="today" label="Today" numeric sort={sort} onSort={toggle} />
                {portfolio.hasValues && <SortHead id="weight" label="Weight" numeric sort={sort} onSort={toggle} className="hide-sm" />}
              </tr>
            </thead>
            <tbody>
              {rows.map(p => (
                <tr key={p.id}>
                  <td>
                    <div className="stock-cell">
                      <StockLogo symbol={p.ticker} name={p.name} type={p.asset_type} />
                      <div style={{ minWidth: 0 }}>
                        <strong style={{ color: 'var(--ui-ink)' }}>{p.ticker}</strong>
                        <span className="cell-sub movers-name">{p.name}</span>
                      </div>
                    </div>
                  </td>
                  <td className="num">{p.price !== null ? <Tick value={p.price}>{money(p.price, true)}</Tick> : '—'}</td>
                  <td className="num"><Delta value={p.dayChangePct} /></td>
                  {portfolio.hasValues && <td className="num hide-sm">{p.weight !== null ? `${(p.weight * 100).toFixed(1)}%` : '—'}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  )
}
