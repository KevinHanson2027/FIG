'use client'
// Portfolio → Closed positions: what FIG has sold, when, and what it made.
// One row per stock; opening it lists every purchase with its sale. The numbers
// on top always describe the rows below them, so they follow the filters.
import { Fragment, useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, Download, Pencil, Plus, Search } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { groupTrades, holdingCost, isCusipSymbol, totalsOf, tradeGain, type ClosedPosition, type SoldHolding } from '@/lib/closed'
import { symbolKey } from '@/lib/logos'
import { day, heldFor, money, num, shortDate, todayET } from '@/lib/format'
import type { AssetType, ClosedTrade } from '@/lib/types'
import { Modal } from './Modal'
import { must, useConfirm, useMutation } from './feedback'
import { ASSET_TYPES, Gain } from './HoldingsTable'
import { StockLogo } from './StockLogo'
import { Badge, EmptyState, Notice } from './ui'

type SortKey = 'label' | 'first_bought' | 'last_sold' | 'cost' | 'proceeds' | 'gain'

/** Rows shown before "Show all". */
const FIRST = 50

const isBond = (t: Pick<ClosedTrade, 'asset_type'>) => t.asset_type === 'bond'
const saleDays = (trades: ClosedTrade[]) => new Set(trades.map(t => t.sold_on)).size

/** "Mid-Cap" and "mid cap" both match, and a search finds the start of any word. */
const words = (s: string) => ` ${s.toLowerCase().replace(/[^a-z0-9&]+/g, ' ')}`

function toCsv(positions: ClosedPosition[]) {
  const head = ['Symbol', 'Name', 'Type', 'Bought', 'Sold', 'Shares or face', 'Cost', 'Sold for', 'Gain $', 'Gain %']
  const esc = (v: unknown) => { const s = v === null || v === undefined ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s }
  const lines = positions.flatMap(p => p.trades.map(t => {
    const gain = tradeGain(t)
    return [t.symbol, t.name, t.asset_type, t.acquired_on, t.sold_on, t.shares, t.cost?.toFixed(2), t.proceeds.toFixed(2),
      gain.toFixed(2), t.cost ? ((gain / t.cost) * 100).toFixed(2) : ''].map(esc).join(',')
  }))
  return [head.join(','), ...lines].join('\n')
}

export function ClosedPositions({ trades, held, waiting, canManage }: {
  trades: ClosedTrade[]
  /** Tickers and CUSIPs FIG owns today. */
  held: string[]
  /** Marked as sold in the portal, but the sale isn't listed yet. */
  waiting: SoldHolding[]
  canManage: boolean
}) {
  const [query, setQuery] = useState('')
  const [year, setYear] = useState('all')
  const [sort, setSort] = useState<{ key: SortKey; asc: boolean }>({ key: 'last_sold', asc: false })
  const [open, setOpen] = useState<Set<string>>(new Set())
  const [all, setAll] = useState(false)
  const [editing, setEditing] = useState<{ trade?: ClosedTrade; from?: SoldHolding } | null>(null)
  const owned = useMemo(() => new Set(held.map(symbolKey)), [held])
  const years = useMemo(() => [...new Set(trades.map(t => t.sold_on.slice(0, 4)))].sort().reverse(), [trades])
  const updated = useMemo(() => trades.reduce((latest, t) => (t.updated_at > latest ? t.updated_at : latest), ''), [trades])

  const positions = useMemo(() => {
    const wanted = words(query).trimEnd()
    const list = groupTrades(trades.filter(t => (year === 'all' || t.sold_on.startsWith(year)) && words(`${t.symbol} ${t.name}`).includes(wanted)))
    if (sort.key === 'last_sold' && !sort.asc) return list // already in this order
    return list.sort((a, b) => {
      const av = a[sort.key], bv = b[sort.key]
      const cmp = typeof av === 'number' && typeof bv === 'number' ? av - bv : String(av ?? '').localeCompare(String(bv ?? ''))
      return sort.asc ? cmp : -cmp
    })
  }, [trades, query, year, sort])
  const totals = useMemo(() => totalsOf(positions), [positions])
  const winners = positions.filter(p => p.gain > 0).length
  const rows = all ? positions : positions.slice(0, FIRST)
  const toggle = (key: string) => setOpen(s => { const n = new Set(s); if (n.has(key)) n.delete(key); else n.add(key); return n })

  function header(key: SortKey, label: string, numeric = false, extra = '') {
    const active = sort.key === key
    return (
      <th className={`sortable${numeric ? ' num' : ''}${extra ? ` ${extra}` : ''}`} aria-sort={active ? (sort.asc ? 'ascending' : 'descending') : 'none'}
        onClick={() => setSort(s => ({ key, asc: s.key === key ? !s.asc : key === 'label' }))}>
        {label} {active && (sort.asc ? <ArrowUp size={12} style={{ verticalAlign: -1 }} /> : <ArrowDown size={12} style={{ verticalAlign: -1 }} />)}
      </th>
    )
  }

  function exportCsv() {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([toCsv(positions)], { type: 'text/csv' }))
    a.download = `fig-closed-positions-${todayET()}.csv`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  return (
    <>
      {waiting.length > 0 && (
        <section className="ui-card" style={{ marginBottom: 24 }}>
          <div className="ui-card-head">
            <div>
              <h2>Sale not recorded yet</h2>
              <p>{canManage ? 'These were marked as sold. Add the dates and amounts from Fidelity to move them into the list below.' : 'These were sold. The dates and amounts are on their way.'}</p>
            </div>
          </div>
          <ul className="ui-list">
            {waiting.map(h => (
              <li key={h.id} className="ui-list-item">
                <div className="stock-cell" style={{ flex: 1, minWidth: 0 }}>
                  <StockLogo symbol={h.ticker} name={h.name} type={h.asset_type} />
                  <div style={{ minWidth: 0 }}>
                    <strong style={{ color: 'var(--ui-ink)' }}>{h.ticker ?? h.name}</strong>
                    <span className="cell-sub">{h.sold_on ? `Marked as sold ${day(h.sold_on)}` : 'Marked as sold'}</span>
                  </div>
                </div>
                {canManage && <button type="button" className="ui-btn ui-btn-secondary ui-btn-sm" onClick={() => setEditing({ from: h })}>Add the sale</button>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="ui-card">
        <div className="ui-card-head">
          <div style={{ minWidth: 0 }}>
            <h2>Closed positions</h2>
            <p>{years.length > 0 ? `Everything FIG has sold since ${years[years.length - 1]}. Click a stock to see each purchase and sale.` : 'Everything FIG has sold.'}</p>
          </div>
          <div className="ui-row">
            {trades.length > 0 && <button type="button" className="ui-btn ui-btn-ghost ui-btn-sm" onClick={exportCsv}><Download size={15} /> CSV</button>}
            {canManage && <button type="button" className="ui-btn ui-btn-secondary ui-btn-sm" onClick={() => setEditing({})}><Plus size={15} /> Add sale</button>}
          </div>
        </div>

        {trades.length === 0 ? (
          <EmptyState title="No sales recorded yet">
            {canManage ? 'Add one here, or drop Fidelity’s Closed positions download into Update from Fidelity.' : 'Sales appear here once they are added from Fidelity.'}
          </EmptyState>
        ) : (
          <>
            <div className="closed-filters">
              <label className="closed-search">
                <Search size={15} aria-hidden />
                <input className="ui-input" type="search" placeholder="Search ticker or company" aria-label="Search closed positions" value={query} onChange={e => setQuery(e.target.value)} />
              </label>
              <select className="ui-select" aria-label="Year sold" value={year} onChange={e => setYear(e.target.value)}>
                <option value="all">All years</option>
                {years.map(y => <option key={y} value={y}>Sold in {y}</option>)}
              </select>
            </div>

            <div className="closed-totals" aria-live="polite">
              <div>
                <div className="snapshot-label">Realized gain</div>
                <div className="snapshot-value"><Signed v={totals.gain} /></div>
                <div className="snapshot-sub">{totals.gainPct !== null ? `${percent(totals.gainPct)} on cost` : ' '}</div>
              </div>
              <dl className="snapshot-returns closed-returns">
                <div><dt>Cost</dt><dd>{money(totals.cost)}</dd></div>
                <div><dt>Sold for</dt><dd>{money(totals.proceeds)}</dd></div>
                <div><dt>Winners</dt><dd>{winners} of {positions.length}</dd></div>
              </dl>
            </div>

            {positions.length === 0 ? (
              <EmptyState title="Nothing matches" action={<button type="button" className="ui-btn ui-btn-secondary" onClick={() => { setQuery(''); setYear('all') }}>Clear filters</button>}>
                Try another ticker, company or year.
              </EmptyState>
            ) : (
              <div className="ui-table-wrap">
                <table className="ui-table holdings-grid closed-grid">
                  <thead>
                    <tr>
                      {header('label', 'Holding')}
                      {header('first_bought', 'First bought', false, 'hide-sm')}
                      {header('last_sold', 'Last sold', false, 'hide-sm')}
                      {header('cost', 'Cost', true, 'hide-sm')}
                      {header('proceeds', 'Sold for', true, 'hide-sm')}
                      {header('gain', 'Gain / loss', true)}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map(p => {
                      const expanded = open.has(p.key)
                      const sales = saleDays(p.trades)
                      return (
                        <Fragment key={p.key}>
                          <tr className={`holding-row${expanded ? ' open' : ''}`} onClick={() => toggle(p.key)}>
                            <td>
                              <div className="holding-name">
                                <button type="button" className="holding-toggle" aria-expanded={expanded} aria-label={`${expanded ? 'Hide' : 'Show'} sales of ${p.label}`}
                                  onClick={e => { e.stopPropagation(); toggle(p.key) }}>
                                  {expanded ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                                </button>
                                <StockLogo symbol={p.symbol} name={p.name} type={p.asset_type} />
                                <div style={{ minWidth: 0 }}>
                                  <span className="closed-label"><strong>{p.label}</strong>{owned.has(p.key) && <Badge title="FIG also owns this today">Still held</Badge>}</span>
                                  <span className="cell-sub holding-sub">{isCusipSymbol(p.symbol) ? `${ASSET_TYPES.find(t => t.value === p.asset_type)?.label ?? 'Security'} · ${p.symbol}` : p.name}</span>
                                  <span className="cell-sub show-sm">Sold {day(p.last_sold)}</span>
                                </div>
                              </div>
                            </td>
                            <td className="nowrap hide-sm">{day(p.first_bought)}</td>
                            <td className="nowrap hide-sm">
                              {day(p.last_sold)}
                              <span className="cell-sub">{sales > 1 ? `${sales} sales` : p.first_bought ? `Held ${heldFor(p.first_bought, p.last_sold, 'under a day')}` : ''}</span>
                            </td>
                            <td className="num hide-sm">{money(p.cost)}</td>
                            <td className="num hide-sm">{money(p.proceeds)}</td>
                            <td className="num"><Gain value={p.gain} fraction={p.gainPct} /></td>
                          </tr>
                          {expanded && (
                            <tr className="holding-detail">
                              <td colSpan={6}><Sales trades={p.trades} onEdit={canManage ? trade => setEditing({ trade }) : undefined} /></td>
                            </tr>
                          )}
                        </Fragment>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}

            <div className="closed-foot">
              {rows.length < positions.length && (
                <button type="button" className="ui-btn ui-btn-secondary ui-btn-sm" onClick={() => setAll(true)}>Show all {positions.length}</button>
              )}
              <p>From Fidelity&apos;s closed positions, which leave out dividends and Treasury bills held to maturity. Last updated {shortDate(updated)}.</p>
            </div>
          </>
        )}
      </section>

      {editing && <SaleForm trade={editing.trade ?? null} from={editing.from ?? null} trades={trades} onClose={() => setEditing(null)} />}
    </>
  )
}

const percent = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v * 100).toFixed(2)}%`

function Signed({ v }: { v: number }) {
  return <span className={v > 0 ? 'ui-up' : v < 0 ? 'ui-down' : ''}>{v > 0 ? '+' : v < 0 ? '−' : ''}{money(Math.abs(v))}</span>
}

/* ---------- Each purchase and its sale ---------- */

function perShare(total: number | null, t: ClosedTrade) {
  if (total === null || !t.shares) return null
  return isBond(t) ? `${num((total / t.shares) * 100, 3)} per $100` : `${money(total / t.shares, true)} a share`
}

function Sales({ trades, onEdit }: { trades: ClosedTrade[]; onEdit?: (t: ClosedTrade) => void }) {
  const bond = isBond(trades[0])
  return (
    <div className="holding-detail-body">
      <table className="ui-table closed-sales">
        <thead>
          <tr>
            <th className="hide-sm">Bought</th><th>Sold</th><th className="hide-sm">Held</th><th className="num hide-sm">{bond ? 'Face' : 'Shares'}</th>
            <th className="num hide-sm">Cost</th><th className="num hide-sm">Sold for</th><th className="num">Gain / loss</th>{onEdit && <th className="closed-edit" aria-label="Actions" />}
          </tr>
        </thead>
        <tbody>
          {trades.map(t => {
            const gain = tradeGain(t)
            return (
              <tr key={t.id}>
                <td className="nowrap hide-sm">{day(t.acquired_on)}</td>
                <td className="nowrap">
                  {day(t.sold_on)}
                  <span className="cell-sub show-sm">
                    {t.acquired_on && <>Bought {day(t.acquired_on)}<br /></>}
                    {t.shares !== null && <>{bond ? `${money(t.shares)} face` : `${num(t.shares, 4)} share${t.shares === 1 ? '' : 's'}`}<br /></>}
                    {t.cost === null ? 'Cost unknown' : money(t.cost, true)} → {money(t.proceeds, true)}
                  </span>
                </td>
                <td className="nowrap hide-sm">{t.acquired_on ? heldFor(t.acquired_on, t.sold_on) : '—'}</td>
                <td className="num hide-sm">{t.shares === null ? '—' : bond ? money(t.shares) : num(t.shares, 4)}</td>
                <td className="num hide-sm" title={t.cost === null ? 'Fidelity has no cost for this one, so all of it counts as gain' : undefined}>
                  {t.cost === null ? 'Unknown' : money(t.cost, true)}<span className="cell-sub">{perShare(t.cost, t)}</span>
                </td>
                <td className="num hide-sm">{money(t.proceeds, true)}<span className="cell-sub">{perShare(t.proceeds, t)}</span></td>
                <td className="num"><Gain value={gain} fraction={t.cost ? gain / t.cost : null} cents /></td>
                {onEdit && (
                  <td className="closed-edit">
                    <button type="button" className="ui-btn ui-btn-ghost ui-btn-sm ui-btn-icon" aria-label={`Edit the sale on ${day(t.sold_on)}`} onClick={() => onEdit(t)}><Pencil size={15} /></button>
                  </td>
                )}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

/* ---------- Add / edit ---------- */

function SaleForm({ trade, from, trades, onClose }: {
  /** The sale to edit, or null for a new one. */
  trade: ClosedTrade | null
  /** A holding marked as sold, to start a new sale from. */
  from: SoldHolding | null
  trades: ClosedTrade[]
  onClose: () => void
}) {
  const text = (n: number | null | undefined) => (n === null || n === undefined ? '' : String(n))
  const [f, setF] = useState({
    symbol: trade?.symbol ?? from?.ticker ?? from?.cusip ?? '',
    name: trade?.name ?? from?.name ?? '',
    asset_type: trade?.asset_type ?? from?.asset_type ?? 'equity' as AssetType,
    acquired_on: trade?.acquired_on ?? from?.purchased_on ?? '',
    sold_on: trade?.sold_on ?? '',
    shares: text(trade ? trade.shares : from && Number(from.shares) ? Number(from.shares) : null),
    cost: text(trade ? trade.cost : from ? holdingCost(from) : null),
    proceeds: text(trade?.proceeds),
  })
  const [error, setError] = useState('')
  const { run, pending } = useMutation()
  const confirm = useConfirm()
  const today = todayET()
  const bond = f.asset_type === 'bond'
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF(x => ({ ...x, [k]: e.target.value }))
  const gain = f.proceeds ? Number(f.proceeds) - Number(f.cost || 0) : null

  /** A stock FIG has sold before keeps its name and type. Otherwise the live quote knows the name. */
  async function fillName() {
    const key = symbolKey(f.symbol)
    if (!key || f.name) return
    const known = trades.find(t => symbolKey(t.symbol) === key)
    if (known) { setF(x => ({ ...x, symbol: known.symbol, name: known.name, asset_type: known.asset_type })); return }
    if (isCusipSymbol(f.symbol.trim().toUpperCase())) return
    try {
      const ticker = f.symbol.trim().toUpperCase()
      const name = (await (await fetch(`/api/quotes?symbols=${encodeURIComponent(ticker)}`)).json()).quotes?.[ticker]?.name
      if (name) setF(x => ({ ...x, name: x.name || name }))
    } catch { /* they can type it */ }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault()
    const symbol = f.symbol.trim().toUpperCase()
    const acquired_on = f.acquired_on || null
    if (acquired_on && acquired_on > f.sold_on) { setError('The sold date is before the bought date.'); return }
    if (trades.some(t => t.id !== trade?.id && symbolKey(t.symbol) === symbolKey(symbol) && t.acquired_on === acquired_on && t.sold_on === f.sold_on)) {
      setError(`${symbol} already has a sale with these two dates. Edit that one instead.`)
      return
    }
    setError('')
    const row = {
      acquired_on, sold_on: f.sold_on,
      shares: Number(f.shares) || null, cost: f.cost === '' ? null : Number(f.cost), proceeds: Number(f.proceeds),
      ...(trade ? {} : { symbol, name: f.name.trim(), asset_type: f.asset_type }),
    }
    const table = createClient().from('closed_trades')
    const ok = await run(async () => must(trade ? await table.update(row).eq('id', trade.id) : await table.insert(row)), { success: trade ? 'Sale updated' : 'Sale added' })
    if (ok) onClose()
  }

  async function remove() {
    if (!trade || !(await confirm({ title: 'Delete this sale?', body: `${trade.name}, sold ${day(trade.sold_on)} for ${money(trade.proceeds, true)}. This can't be undone.`, confirmLabel: 'Delete', danger: true }))) return
    const ok = await run(async () => must(await createClient().from('closed_trades').delete().eq('id', trade.id)), { success: 'Sale deleted' })
    if (ok) onClose()
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={trade ? `Edit sale of ${trade.symbol}` : 'Add a sale'}
      description={trade ? trade.name : 'The dates and amounts are on Fidelity under Positions → Closed positions.'}
      footer={
        <>
          {trade && <button type="button" className="ui-btn ui-btn-danger" onClick={remove} style={{ marginRight: 'auto' }}>Delete</button>}
          <button type="button" className="ui-btn ui-btn-secondary" onClick={onClose}>Cancel</button>
          <button type="submit" form="sale-form" className="ui-btn ui-btn-primary" disabled={pending}>{pending ? 'Saving…' : 'Save'}</button>
        </>
      }
    >
      {error && <div style={{ marginBottom: 16 }}><Notice tone="error">{error}</Notice></div>}
      <form id="sale-form" onSubmit={save} className="ui-form-grid">
        {!trade && (
          <>
            <div className="ui-field">
              <label htmlFor="c-symbol">Ticker or CUSIP</label>
              <input id="c-symbol" className="ui-input" required maxLength={12} value={f.symbol} onChange={set('symbol')} onBlur={fillName} placeholder="AAPL" style={{ textTransform: 'uppercase' }} />
            </div>
            <div className="ui-field">
              <label htmlFor="c-type">Type</label>
              <select id="c-type" className="ui-select" value={f.asset_type} onChange={set('asset_type')}>
                {ASSET_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </div>
            <div className="ui-field span-2">
              <label htmlFor="c-name">Name</label>
              <input id="c-name" className="ui-input" required maxLength={200} value={f.name} onChange={set('name')} placeholder="Apple" />
            </div>
          </>
        )}
        <div className="ui-field">
          <label htmlFor="c-bought">Bought</label>
          <input id="c-bought" className="ui-input" type="date" max={today} value={f.acquired_on} onChange={set('acquired_on')} />
        </div>
        <div className="ui-field">
          <label htmlFor="c-sold">Sold</label>
          <input id="c-sold" className="ui-input" type="date" required max={today} value={f.sold_on} onChange={set('sold_on')} />
        </div>
        <div className="ui-field">
          <label htmlFor="c-cost">{bond ? 'Total cost ($)' : 'Total cost basis ($)'}</label>
          <input id="c-cost" className="ui-input" type="number" step="0.01" min="0" value={f.cost} onChange={set('cost')} />
        </div>
        <div className="ui-field">
          <label htmlFor="c-proceeds">Sold for, in total ($)</label>
          <input id="c-proceeds" className="ui-input" type="number" step="0.01" min="0" required value={f.proceeds} onChange={set('proceeds')} />
        </div>
        <div className="ui-field">
          <label htmlFor="c-shares">{bond ? 'Face amount ($)' : 'Shares'} <span className="ui-muted">(optional)</span></label>
          <input id="c-shares" className="ui-input" type="number" step="any" min="0" value={f.shares} onChange={set('shares')} />
        </div>
        <div className="ui-field">
          <span className="ui-label">Gain / loss</span>
          <div className="closed-form-gain"><Gain value={gain} fraction={gain !== null && Number(f.cost) ? gain / Number(f.cost) : null} cents /></div>
        </div>
      </form>
    </Modal>
  )
}
