'use client'
// The home page's live panels: the portfolio & market snapshot and today's
// biggest movers. The server sections in market.tsx load the data and wrap
// these in <LivePortfolio>, so every number moves with live prices.
import { useMemo, useState } from 'react'
import Link from 'next/link'
import { ChartLine, ChevronRight } from 'lucide-react'
import { money } from '@/lib/format'
import { PORTFOLIO_LEVEL } from '@/lib/portfolio'
import type { MarketLine } from '@/lib/snapshot'
import type { Quote } from '@/lib/types'
import { Card, Delta, EmptyState } from '@/components/portal/ui'
import { LivePrices } from '@/components/portal/LivePrices'
import { StockLogo } from '@/components/portal/StockLogo'
import { Tick, usePortfolio } from '@/components/portal/LivePortfolio'
import { useLiveQuotes } from '@/components/portal/live-quotes'
import { Signed, SignedMoney, marketMove, marketValue, withQuote } from '@/components/portal/SnapshotCard'

/** Panel 1: what the fund is worth, how it did today, and the market around it. */
export function HomeSnapshot({ lines, quotes: initial, asOf }: {
  lines: MarketLine[]
  quotes: Record<string, Quote>
  /** The server's "prices as of" time. */
  asOf: string | null
}) {
  const portfolio = usePortfolio()
  const symbols = useMemo(() => lines.map(l => l.symbol), [lines])
  const quotes = useLiveQuotes(symbols, initial)
  const market = lines.map(l => withQuote(l, quotes[l.symbol.toUpperCase()]))
  const spx = market.find(l => l.symbol === '^GSPC')?.changePct ?? null
  const value = portfolio.hasValues ? portfolio.total : null
  const today = value !== null ? portfolio.dayChangePct : null
  const gainPct = value !== null && portfolio.cost > 0 ? portfolio.gain / portfolio.cost : null

  return (
    <section className="ui-card home-snap" aria-label="Portfolio and markets">
      <div className="ui-card-head">
        <h2>Portfolio and markets</h2>
        <div className="ui-row" style={{ gap: 16 }}>
          <LivePrices compact quotedAt={portfolio.quotedAt} asOf={asOf} />
          <Link href="/portal/portfolio" className="ui-btn ui-btn-ghost ui-btn-sm" aria-label="Open portfolio">Open<span className="hide-sm">&nbsp;portfolio</span> <ChevronRight size={16} /></Link>
        </div>
      </div>

      <div className="ui-card-body">
      <div className="home-snap-fund">
        <div>
          <div className="snapshot-label">Fund value</div>
          <div className="snapshot-value"><Tick value={value} step={1}>{value !== null ? money(value) : '—'}</Tick></div>
          {value === null && <div className="snapshot-sub">Values appear after the holdings are updated from Fidelity.</div>}
        </div>
        <dl className="snapshot-returns home-snap-returns">
          <div>
            <dt>Today</dt>
            <dd><Signed v={today} />{today !== null && <span className="snapshot-dollars"><SignedMoney v={portfolio.dayChange} /></span>}</dd>
          </div>
          <div title="Today's move compared with the S&P 500's, in percentage points">
            <dt>vs S&amp;P 500</dt>
            <dd><Signed v={today !== null && spx !== null ? today - spx : null} points /></dd>
          </div>
          <div title="Unrealized gain on today's holdings against their Fidelity cost basis">
            <dt>Total gain</dt>
            <dd><Signed v={gainPct} />{gainPct !== null && <span className="snapshot-dollars"><SignedMoney v={portfolio.gain} /></span>}</dd>
          </div>
        </dl>
      </div>

      <ul className="home-markets" aria-label="Markets">
        {market.map(l => (
          <li key={l.symbol}>
            <span className="home-market-label">{l.label}</span>
            <strong>{marketValue(l)}</strong>
            <span className="home-market-move">{marketMove(l)}</span>
          </li>
        ))}
      </ul>
      </div>
    </section>
  )
}

const ALL = 'all'
/** The same five rows for the whole fund or one sector, so the card never jumps in size. */
const TOP = 5

/** Panel 2: the holdings that moved most today, for the fund or one sector. */
export function MoversCard() {
  const portfolio = usePortfolio()
  const [sector, setSector] = useState(ALL)
  const sectorOf = (p: { sector: string | null }) => p.sector ?? PORTFOLIO_LEVEL
  const sectors = useMemo(() => {
    const names = [...new Set(portfolio.positions.map(sectorOf))]
    return names.sort((a, b) => Number(a === PORTFOLIO_LEVEL) - Number(b === PORTFOLIO_LEVEL) || a.localeCompare(b))
  }, [portfolio.positions])
  const pool = sector === ALL ? portfolio.positions : portfolio.positions.filter(p => sectorOf(p) === sector)
  const rows = pool
    .filter(p => p.dayChangePct !== null)
    .sort((a, b) => Math.abs(b.dayChangePct!) - Math.abs(a.dayChangePct!))
    .slice(0, TOP)

  return (
    <Card
      title="Biggest movers today"
      actions={
        <select className="ui-select home-filter" aria-label="Movers for sector" value={sector} onChange={e => setSector(e.target.value)}>
          <option value={ALL}>All sectors</option>
          {sectors.map(s => <option key={s} value={s}>{s}</option>)}
        </select>
      }
      tight
    >
      {rows.length === 0 ? (
        <EmptyState icon={<ChartLine size={20} />} title="No price moves right now">
          {pool.length > 0 ? 'Moves appear once live quotes are available.'
            : sector === ALL ? 'Holdings appear after they are updated from Fidelity.' : 'This sector has no holdings.'}
        </EmptyState>
      ) : (
        <div className="ui-table-wrap">
          <table className="ui-table movers">
            <thead>
              <tr>
                <th>Holding</th>
                <th className="num">Price</th>
                <th className="num">Today</th>
                {portfolio.hasValues && <th className="num hide-sm">Weight</th>}
              </tr>
            </thead>
            <tbody>
              {rows.map(p => (
                <tr key={p.id}>
                  <td>
                    <div className="stock-cell">
                      <StockLogo symbol={p.ticker} name={p.name} type={p.asset_type} />
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 700, color: 'var(--ui-ink)' }}>{p.ticker ?? '—'}</div>
                        <div className="ui-small ui-muted movers-name">{p.name}</div>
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
