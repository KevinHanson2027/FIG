'use client'
// Sector Workspace → Overview: the sector's stocks beside the chart of the one
// you click, laid out like Dashboard → Markets. The dots on the chart are FIG's
// purchases, and what FIG owns of the stock is listed underneath.
import { useMemo, useRef, useState } from 'react'
import { Pencil, Plus } from 'lucide-react'
import { money, pct, todayET } from '@/lib/format'
import { BENCHMARKS } from '@/lib/markets'
import type { Position, SpyReturns } from '@/lib/portfolio'
import type { ChartData } from '@/lib/ranges'
import type { Holding, Quote } from '@/lib/types'
import { Change, HoldingDetails, holdingNote, isBond } from '@/components/portal/HoldingDetails'
import { HoldingForm } from '@/components/portal/HoldingForm'
import { PriceChart, type Held } from '@/components/portal/PriceChart'
import { Signed, SignedMoney } from '@/components/portal/SnapshotCard'
import { StockLogo } from '@/components/portal/StockLogo'
import { SortHead, sorted, useSort } from '@/components/portal/sort'
import { Tick, usePortfolio, useSpyReturns } from '@/components/portal/LivePortfolio'
import { useLiveQuotes } from '@/components/portal/live-quotes'
import { EmptyState } from '@/components/portal/ui'
import { showOnPhone } from '@/components/portal/explore'

type Column = 'name' | 'price' | 'today' | 'gain'

/** What the chart needs to know about FIG's shares. */
function heldOf(p: Position): Held {
  const since = p.buys?.[0].date ?? p.purchased_on
  return {
    average: p.cost_basis, since,
    buys: p.buys ?? (since && p.cost ? [{ date: since, shares: p.shares, cost: p.cost }] : []),
  }
}

export function SectorStocks({ sector, benchmark, quotes: initial, chart, spy: matched, canEdit, canManageAll, sectorOptions }: {
  sector: string
  /** The fund that tracks this sector, such as XLK. */
  benchmark: { symbol: string; label: string } | null
  quotes: Record<string, Quote>
  /** The first stock's chart, so it's there right away. */
  chart: ChartData | null
  /** What the same money would have returned in the S&P 500. */
  spy: SpyReturns | null
  canEdit: boolean
  canManageAll: boolean
  sectorOptions: string[]
}) {
  const portfolio = usePortfolio()
  const held = useMemo(() => portfolio.positions.filter(p => p.sector === sector).sort((a, b) => (b.value ?? 0) - (a.value ?? 0)), [portfolio, sector])
  const quotes = useLiveQuotes([...held.map(p => p.ticker), benchmark?.symbol], initial)
  const spy = useSpyReturns(matched)
  const { sort, toggle } = useSort<Column>()
  const [pickedId, setPickedId] = useState(held[0]?.id)
  const [editing, setEditing] = useState<Holding | 'new' | null>(null)
  const chartRef = useRef<HTMLDivElement>(null)
  const today = todayET()

  const rows = sorted(held, sort, (p, key) => (key === 'name' ? p.ticker ?? p.name : key === 'price' ? p.price : key === 'today' ? p.dayChangePct : p.gainPct))
  const picked = held.find(p => p.id === pickedId) ?? held[0]
  const item = useMemo(() => (picked?.ticker ? { symbol: picked.ticker.toUpperCase(), label: picked.ticker, note: picked.name, unit: 'usd' as const } : null), [picked?.ticker, picked?.name])
  const owned = useMemo(() => (picked ? heldOf(picked) : null), [picked])
  const benchmarks = useMemo(() => (benchmark ? [benchmark, ...BENCHMARKS] : BENCHMARKS), [benchmark])

  // The sector as a whole
  const slice = portfolio.sectors.find(s => s.sector === sector)
  const change = held.reduce((s, p) => s + (p.dayChange ?? 0), 0)
  const costed = held.filter(p => p.gain !== null)
  const cost = costed.reduce((s, p) => s + p.cost!, 0)
  const gain = costed.reduce((s, p) => s + p.gain!, 0)
  const compared = costed.filter(p => spy[p.id] !== undefined)
  const comparedCost = compared.reduce((s, p) => s + p.cost!, 0)
  const index = comparedCost ? compared.reduce((s, p) => s + p.cost! * spy[p.id], 0) / comparedCost : null
  const ahead = index !== null ? compared.reduce((s, p) => s + p.gain!, 0) / comparedCost - index : null
  const theirs = benchmark ? quotes[benchmark.symbol] : undefined
  const add = canEdit ? <button type="button" className="ui-btn ui-btn-ghost ui-btn-sm" onClick={() => setEditing('new')}><Plus size={15} /> Add</button> : null

  function show(p: Position) {
    setPickedId(p.id)
    showOnPhone(chartRef.current)
  }

  const edit = canEdit && picked ? <button type="button" className="ui-btn ui-btn-ghost ui-btn-sm" onClick={() => setEditing(picked)}><Pencil size={15} /> Edit</button> : null
  const logo = picked && <StockLogo symbol={picked.ticker} name={picked.name} type={picked.asset_type} size={40} />

  return (
    <section className="ui-card">
      <div className="ui-card-head">
        <h2>{sector} holdings</h2>
        {add}
      </div>

      {!picked ? (
        <EmptyState title={`No ${sector} holdings yet`}>Positions appear here once a PM or a co-president adds them.</EmptyState>
      ) : (
        <>
          {slice && slice.value > 0 && (
            <dl className="fact-row">
              <div>
                <dt>Value</dt>
                <dd><Tick value={slice.value} step={1}>{money(slice.value)}</Tick><span className="cell-sub">{pct(slice.weight, 1, false)} of the fund</span></dd>
              </div>
              {held.some(p => p.ticker) && (
                <div>
                  <dt>Today</dt>
                  <dd>
                    <Signed v={slice.dayChangePct} />
                    <span className="cell-sub">{theirs?.changePct !== null && theirs?.changePct !== undefined ? <>{benchmark!.symbol} <Change v={theirs.changePct} /></> : <SignedMoney v={change} />}</span>
                  </dd>
                </div>
              )}
              {cost > 0 && (
                <div>
                  <dt>Gain since bought</dt>
                  <dd><Signed v={gain / cost} /><span className="cell-sub"><SignedMoney v={gain} /></span></dd>
                </div>
              )}
              {ahead !== null && index !== null && (
                <div>
                  <dt>vs. S&amp;P 500</dt>
                  <dd>
                    <span className={ahead >= 0 ? 'ui-up' : 'ui-down'}>{ahead >= 0 ? 'Ahead' : 'Behind'} by {Math.abs(ahead * 100).toFixed(1)} pts</span>
                    <span className="cell-sub">S&amp;P 500 <Change v={index} /> from the same dates</span>
                  </dd>
                </div>
              )}
            </dl>
          )}
          <div className="explore">
            <div className="explore-list">
              <table className="ui-table explore-table">
                <thead>
                  <tr>
                    <SortHead id="name" label="Holding" sort={sort} onSort={toggle} />
                    <SortHead id="price" label="Price" numeric sort={sort} onSort={toggle} className="hide-sm" />
                    <SortHead id="today" label="Today" numeric sort={sort} onSort={toggle} />
                    <SortHead id="gain" label="Gain" numeric sort={sort} onSort={toggle} />
                  </tr>
                </thead>
                <tbody>
                  {rows.map(p => {
                    const on = p.id === picked.id
                    return (
                      <tr key={p.id} className={`is-clickable${on ? ' on' : ''}`} onClick={() => show(p)}>
                        <td>
                          <div className="stock-cell">
                            <StockLogo symbol={p.ticker} name={p.name} type={p.asset_type} size={28} />
                            <div style={{ minWidth: 0 }}>
                              <button type="button" className="explore-pick" aria-pressed={on}>{p.ticker ?? p.name}</button>
                              <span className="cell-sub">{holdingNote(p)}</span>
                            </div>
                          </div>
                        </td>
                        <td className="num hide-sm">{p.price === null ? '—' : isBond(p) ? p.price.toFixed(2) : <Tick value={p.price}>{money(p.price, true)}</Tick>}</td>
                        <td className="num"><Change v={p.dayChangePct} /></td>
                        <td className="num"><Change v={p.gainPct} /></td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <div className="explore-chart" ref={chartRef}>
              {item ? (
                <PriceChart item={item} quote={quotes[item.symbol]} held={owned} logo={logo} actions={edit} opens="held" initial={chart?.symbol === item.symbol ? chart : null} benchmarks={benchmarks} />
              ) : (
                <div className="price-head">
                  {logo}
                  <div className="price-name"><h3>{picked.name}</h3><p>{holdingNote(picked)}</p></div>
                  {edit && <div className="price-actions">{edit}</div>}
                </div>
              )}
              <HoldingDetails p={picked} spy={spy[picked.id] ?? null} today={today} showPrice={!item} />
            </div>
          </div>
        </>
      )}

      {editing && (
        <HoldingForm
          holding={editing === 'new' ? null : editing}
          sectorOptions={canManageAll ? sectorOptions : [sector]}
          allowPortfolioLevel={canManageAll}
          canDelete={canManageAll}
          defaultSector={sector}
          onClose={() => setEditing(null)}
        />
      )}
    </section>
  )
}
