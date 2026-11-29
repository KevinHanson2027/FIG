'use client'
// The home page's portfolio tiles and holdings table, kept live. The server
// sections in market.tsx load the data and wrap these in <LivePortfolio>.
import Link from 'next/link'
import { ChartLine } from 'lucide-react'
import { money } from '@/lib/format'
import { averageDayChange } from '@/lib/portfolio'
import type { Quote } from '@/lib/types'
import { Card, Delta, EmptyState, Stat } from '@/components/portal/ui'
import { LivePrices } from '@/components/portal/LivePrices'
import { Tick, usePortfolio } from '@/components/portal/LivePortfolio'
import { useLiveQuotes } from '@/components/portal/live-quotes'

export function HomeTiles({ sector, benchmark, quotes: initial, asOf }: {
  sector: string
  benchmark: string
  /** The benchmark's quote as the server rendered it. */
  quotes: Record<string, Quote>
  /** The server's "prices as of" time. */
  asOf: string | null
}) {
  const portfolio = usePortfolio()
  const quotes = useLiveQuotes([benchmark], initial)
  const bench = quotes[benchmark.toUpperCase()]
  const mine = portfolio.positions.filter(p => p.sector === sector)
  const base = mine.reduce((s, p) => s + ((p.value ?? 0) - (p.dayChange ?? 0)), 0)
  const sectorMove = mine.some(p => p.value)
    ? (base > 0 ? mine.reduce((s, p) => s + (p.dayChange ?? 0), 0) / base : null)
    : averageDayChange(mine)

  return (
    <>
      {portfolio.hasValues ? (
        <Stat label="Portfolio value" icon={<ChartLine size={15} />} value={<Tick value={portfolio.total} step={1}>{money(portfolio.total)}</Tick>}
          sub={<><Delta value={portfolio.dayChangePct} money={money(Math.abs(portfolio.dayChange))} /> <span className="ui-muted">today</span> <LivePrices compact quotedAt={portfolio.quotedAt} asOf={asOf} /></>} />
      ) : (
        <Stat label="Portfolio today" icon={<ChartLine size={15} />} value={<Delta value={averageDayChange(portfolio.positions)} />}
          sub={`Average move across ${portfolio.positions.length} holdings`} />
      )}
      {mine.length > 0 ? (
        <Stat label={`${sector} today`} value={<Delta value={sectorMove} />}
          sub={<>{mine.length} holding{mine.length === 1 ? '' : 's'}{bench ? <> · {benchmark} <Delta value={bench.changePct} /></> : null}</>} />
      ) : (
        <Stat label="S&P 500 today" value={<Delta value={bench?.changePct} />} sub={bench?.price ? `SPY ${money(bench.price, true)}` : 'Market data unavailable'} />
      )}
    </>
  )
}

export function SectorHoldingsCard({ sector }: { sector: string }) {
  const portfolio = usePortfolio()
  const mine = portfolio.positions.filter(p => p.sector === sector)
  const showingMovers = mine.length === 0
  const rows = showingMovers
    ? [...portfolio.positions].filter(p => p.dayChangePct !== null).sort((a, b) => Math.abs(b.dayChangePct!) - Math.abs(a.dayChangePct!)).slice(0, 6)
    : mine

  return (
    <Card
      title={showingMovers ? "Today's biggest movers" : `${sector} holdings`}
      description={showingMovers ? 'Largest moves in the FIG portfolio today' : undefined}
      actions={<Link href="/portal/portfolio" className="ui-btn ui-btn-ghost ui-btn-sm">Full portfolio</Link>}
      tight
    >
      {rows.length === 0 ? (
        <EmptyState icon={<ChartLine size={20} />} title="No price data right now">Market data will appear once quotes are available.</EmptyState>
      ) : (
        <div className="ui-table-wrap">
          <table className="ui-table">
            <thead>
              <tr>
                <th>Holding</th>
                <th className="num">Price</th>
                <th className="num">Today</th>
                {portfolio.hasValues && <th className="num">Weight</th>}
              </tr>
            </thead>
            <tbody>
              {rows.map(p => (
                <tr key={p.id}>
                  <td>
                    <div style={{ fontWeight: 700, color: 'var(--ui-ink)' }}>{p.ticker ?? '—'}</div>
                    <div className="ui-small ui-muted" style={{ maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.name}</div>
                  </td>
                  <td className="num">{p.price !== null ? <Tick value={p.price}>{money(p.price, true)}</Tick> : p.ticker ? '—' : money(p.manual_value)}</td>
                  <td className="num"><Delta value={p.dayChangePct} /></td>
                  {portfolio.hasValues && <td className="num">{p.weight !== null ? `${(p.weight * 100).toFixed(1)}%` : '—'}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  )
}
