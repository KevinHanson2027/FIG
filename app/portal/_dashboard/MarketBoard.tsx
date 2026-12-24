'use client'
// Dashboard → Markets: a list of prices beside the chart of the one you click.
// The search box charts any stock, and the star keeps it in "My list".
import { useMemo, useRef, useState } from 'react'
import { Star } from 'lucide-react'
import { MARKET_GROUPS, marketItem, showChange, showPrice, type MarketItem } from '@/lib/markets'
import type { ChartData } from '@/lib/ranges'
import type { Quote } from '@/lib/types'
import { PriceChart } from '@/components/portal/PriceChart'
import { SymbolSearch } from '@/components/portal/SearchBox'
import { SortHead, sorted, useSort } from '@/components/portal/sort'
import { Tick } from '@/components/portal/LivePortfolio'
import { useLiveQuotes } from '@/components/portal/live-quotes'
import { EmptyState } from '@/components/portal/ui'
import { showOnPhone } from '@/components/portal/explore'
import { useMyList } from './useMyList'

const MINE = 'mine'
type Column = 'name' | 'price' | 'today'

const todayOf = (i: MarketItem, q: Quote | undefined) => showChange(q?.previousClose, q?.price, i.unit)

export function MarketBoard({ quotes: initial, chart }: {
  quotes: Record<string, Quote>
  /** The first market's prices today, so its chart is there right away. */
  chart: ChartData | null
}) {
  const [group, setGroup] = useState(MARKET_GROUPS[0].id)
  const [picked, setPicked] = useState(MARKET_GROUPS[0].items[0])
  const { sort, toggle } = useSort<Column>()
  const mine = useMyList()
  const chartRef = useRef<HTMLDivElement>(null)

  const listed = useMemo(() => (group === MINE ? mine.symbols.map(s => marketItem(s)) : MARKET_GROUPS.find(g => g.id === group)!.items), [group, mine.symbols])
  const quotes = useLiveQuotes([...listed.map(i => i.symbol), picked.symbol], initial)
  // A stock from someone's own list takes its name from its quote.
  const items = listed.map(i => (i.note ? i : { ...i, note: quotes[i.symbol]?.name ?? undefined }))
  const rows = sorted(items, sort, (i, key) => (key === 'name' ? i.label : key === 'price' ? quotes[i.symbol]?.price : todayOf(i, quotes[i.symbol])?.value))
  const saved = mine.symbols.includes(picked.symbol)

  function show(item: MarketItem) {
    setPicked(item)
    showOnPhone(chartRef.current)
  }
  function open(id: string) {
    setGroup(id)
    const first = id === MINE ? mine.symbols[0] && marketItem(mine.symbols[0]) : MARKET_GROUPS.find(g => g.id === id)!.items[0]
    if (first) setPicked(first)
  }

  return (
    <section className="ui-card">
      <div className="ui-card-head">
        <h2>Markets</h2>
        <SymbolSearch onPick={m => show(marketItem(m.symbol, m.name))} />
      </div>
      <div className="ui-chips card-chips" role="group" aria-label="Which markets">
        {[...MARKET_GROUPS, { id: MINE, label: 'My list' }].map(g => (
          <button key={g.id} type="button" className={`ui-chip${group === g.id ? ' on' : ''}`} aria-pressed={group === g.id} onClick={() => open(g.id)}>
            {g.label}{g.id === MINE && mine.symbols.length > 0 && <span className="count">{mine.symbols.length}</span>}
          </button>
        ))}
      </div>

      <div className="explore">
        <div className="explore-list">
          {rows.length === 0 ? (
            <EmptyState icon={<Star size={20} />} title="Your list is empty">Search for a stock or open any market, then press Add to my list. Only you see it.</EmptyState>
          ) : (
            <table className="ui-table explore-table">
              <thead>
                <tr>
                  <SortHead id="name" label="Name" sort={sort} onSort={toggle} />
                  <SortHead id="price" label="Price" numeric sort={sort} onSort={toggle} />
                  <SortHead id="today" label="Today" numeric sort={sort} onSort={toggle} />
                </tr>
              </thead>
              <tbody>
                {rows.map(i => {
                  const q = quotes[i.symbol]
                  const move = todayOf(i, q)
                  const on = i.symbol === picked.symbol
                  return (
                    <tr key={i.symbol} className={`is-clickable${on ? ' on' : ''}`} onClick={() => show(i)}>
                      <td>
                        <button type="button" className="explore-pick" aria-pressed={on}>{i.label}</button>
                        {i.note && <span className="cell-sub">{i.note}</span>}
                      </td>
                      <td className="num"><Tick value={q?.price}>{showPrice(q?.price, i.unit)}</Tick></td>
                      <td className="num">{move ? <span className={move.value > 0 ? 'ui-up' : move.value < 0 ? 'ui-down' : 'ui-muted'}>{move.text}</span> : <span className="ui-muted">—</span>}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>
        <div className="explore-chart" ref={chartRef}>
          <PriceChart
            item={picked.note ? picked : { ...picked, note: quotes[picked.symbol]?.name ?? undefined }}
            quote={quotes[picked.symbol]}
            initial={chart?.symbol === picked.symbol ? chart : null}
            actions={
              <button type="button" className={`ui-btn ui-btn-ghost ui-btn-sm star${saved ? ' on' : ''}`} aria-pressed={saved} disabled={!mine.ready} onClick={() => mine.toggle(picked.symbol)}>
                <Star size={16} aria-hidden /> {saved ? 'In my list' : 'Add to my list'}
              </button>
            }
          />
        </div>
      </div>
    </section>
  )
}
