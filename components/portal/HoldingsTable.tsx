'use client'
// Portfolio → Holdings, and a sector's holdings in PM Workspace: search, filter by
// sector, sort by any column, pick the columns, and open a row for its details.
import { Fragment, useMemo, useState } from 'react'
import { ChevronDown, ChevronRight, Download, Pencil, Plus } from 'lucide-react'
import type { Holding } from '@/lib/types'
import { PORTFOLIO_LEVEL, type Position, type SpyReturns } from '@/lib/portfolio'
import { day, heldFor, money, num, todayET } from '@/lib/format'
import { ColumnPicker, useColumns } from './ColumnPicker'
import { HoldingForm } from './HoldingForm'
import { Change, Gain, HoldingDetails, holdingNote, isBond } from './HoldingDetails'
import { StockLogo } from './StockLogo'
import { SearchBox, finds } from './SearchBox'
import { SortHead, sorted, useSort } from './sort'
import { EmptyState } from './ui'
import { Tick, usePortfolio, useSpyReturns } from './LivePortfolio'

type ColumnId = 'sector' | 'shares' | 'cost' | 'today' | 'value' | 'gain' | 'spy' | 'bought'
type SortKey = 'name' | ColumnId

/** Phones show the value and gain; the rest opens under the row. */
const COLUMNS: { id: ColumnId; label: string; numeric?: boolean; phone?: boolean; off?: boolean }[] = [
  { id: 'sector', label: 'Sector' },
  { id: 'shares', label: 'Shares', numeric: true },
  { id: 'cost', label: 'Avg cost', numeric: true },
  { id: 'today', label: 'Price · today', numeric: true },
  { id: 'value', label: 'Value · weight', numeric: true, phone: true },
  { id: 'gain', label: 'Gain / loss', numeric: true, phone: true },
  { id: 'spy', label: 'vs. S&P 500', numeric: true, off: true },
  { id: 'bought', label: 'First bought' },
]
const ONE_SECTOR = COLUMNS.filter(c => c.id !== 'sector')

const sectorOf = (p: Position) => p.sector ?? PORTFOLIO_LEVEL
const nameOf = (p: Position) => p.ticker ?? p.name
const boughtOn = (p: Position) => p.buys?.[0].date ?? p.purchased_on

function toCsv(rows: Position[]) {
  const head = ['Ticker', 'Name', 'Sector', 'Type', 'Shares or face', 'Avg cost', 'Total cost', 'Price', 'Day %', 'Value', 'Weight %',
    'Unrealized $', 'Unrealized %', 'First bought', 'CUSIP', 'Coupon %', 'Maturity', 'Thesis', 'Notes']
  const esc = (v: unknown) => { const s = v === null || v === undefined ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s }
  const lines = rows.map(p => [
    p.ticker, p.name, sectorOf(p), p.asset_type, p.shares, p.cost_basis, p.cost?.toFixed(2), p.price?.toFixed(isBond(p) ? 3 : 2),
    p.dayChangePct !== null ? (p.dayChangePct * 100).toFixed(2) : '', p.value?.toFixed(2),
    p.weight !== null ? (p.weight * 100).toFixed(2) : '', p.gain?.toFixed(2), p.gainPct !== null ? (p.gainPct * 100).toFixed(2) : '',
    boughtOn(p), p.cusip, p.coupon, p.maturity_on, p.thesis_url, p.notes,
  ].map(esc).join(','))
  return [head.join(','), ...lines].join('\n')
}

type HoldingsTableProps = {
  positions: Position[]
  hasValues: boolean
  editableSectors: string[]
  sectorOptions: string[]
  canManageAll: boolean
  showSector?: boolean
  title?: string
  /** Shown as its own row under "All" so the total matches the account. */
  cash?: number
  canImport?: boolean
  /** What the same money would have returned in the S&P 500. */
  spy?: SpyReturns | null
}

/** The holdings table with live prices, inside <LivePortfolio>. With `sector`,
 *  only that sector's holdings (weights stay shares of the whole fund). */
export function LiveHoldings({ sector, withCash = false, ...props }: Omit<HoldingsTableProps, 'positions' | 'hasValues' | 'cash'> & { sector?: string; withCash?: boolean }) {
  const portfolio = usePortfolio()
  const positions = useMemo(() => (sector ? portfolio.positions.filter(p => p.sector === sector) : portfolio.positions), [portfolio, sector])
  return <HoldingsTable {...props} positions={positions} hasValues={portfolio.hasValues} cash={withCash ? portfolio.cash : 0} />
}

export function HoldingsTable({ positions, hasValues, editableSectors, sectorOptions, canManageAll, showSector = true, title = 'Holdings', cash = 0, canImport = false, spy: matched }: HoldingsTableProps) {
  const all = showSector ? COLUMNS : ONE_SECTOR
  const [filter, setFilter] = useState('')
  const [query, setQuery] = useState('')
  const { sort, toggle } = useSort<SortKey>(hasValues ? { key: 'value', asc: false } : { key: 'name', asc: true })
  const { shown, toggle: toggleColumn } = useColumns(showSector ? 'holdings' : 'sector-holdings', all)
  const [editing, setEditing] = useState<Holding | 'new' | null>(null)
  const [open, setOpen] = useState<Set<string>>(new Set())
  const spy = useSpyReturns(matched)
  const today = todayET()
  const columns = all.filter(c => shown.includes(c.id))
  const canEdit = (sector: string | null) => canManageAll || (sector !== null && editableSectors.includes(sector))
  const canAdd = canManageAll || editableSectors.length > 0
  const toggleRow = (id: string) => setOpen(s => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })

  const sectors = useMemo(() => {
    const m = new Map<string, number>()
    for (const p of positions) m.set(sectorOf(p), (m.get(sectorOf(p)) ?? 0) + 1)
    return [...m.entries()]
  }, [positions])
  const on = sectors.some(([s]) => s === filter) ? filter : ''

  const ahead = (p: Position) => (spy[p.id] !== undefined && p.gainPct !== null ? p.gainPct - spy[p.id] : null)
  const rows = sorted(
    positions.filter(p => (!on || sectorOf(p) === on) && finds(query, `${p.ticker ?? ''} ${p.name} ${sectorOf(p)}`)),
    sort,
    (p, key) => (key === 'name' ? nameOf(p) : key === 'sector' ? sectorOf(p) : key === 'shares' ? p.shares : key === 'cost' ? p.cost_basis
      : key === 'today' ? p.dayChangePct : key === 'value' ? p.value : key === 'gain' ? p.gainPct : key === 'spy' ? ahead(p) : boughtOn(p)),
  )

  const withGain = rows.filter(p => p.gain !== null)
  const cost = withGain.reduce((s, p) => s + p.cost!, 0)
  const gain = withGain.reduce((s, p) => s + p.gain!, 0)
  const showCash = !on && !query.trim() && cash > 0 && hasValues
  const grand = rows.reduce((s, p) => s + (p.value ?? 0), 0) + (showCash ? cash : 0)
  const weight = rows.reduce((s, p) => s + (p.weight ?? 0), 0) + (showCash && grand ? cash / grand : 0)
  const unlisted = positions.filter(p => p.ticker && !p.buys).length

  function exportCsv() {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([toCsv(rows)], { type: 'text/csv' }))
    a.download = `fig-holdings-${today}.csv`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  function cell(p: Position, id: ColumnId): React.ReactNode {
    const bond = isBond(p)
    switch (id) {
      case 'sector': return <span className="nowrap ui-small">{sectorOf(p)}</span>
      case 'shares': return bond ? <span title="Face amount">{money(p.shares)}</span> : p.ticker ? (p.shares ? num(p.shares, 4) : <span className="ui-badge ui-badge-amber">Add</span>) : '—'
      case 'cost': return <span title={bond ? 'Per $100 of face' : undefined}>{p.cost_basis === null ? '—' : bond ? num(p.cost_basis, 3) : money(p.cost_basis, true)}</span>
      case 'today': return (
        <>
          <span title={bond ? 'Per $100 of face, from Fidelity' : undefined}>{p.price === null ? '—' : bond ? num(p.price, 3) : <Tick value={p.price}>{money(p.price, true)}</Tick>}</span>
          <span className="cell-sub">{p.ticker ? (p.priceSource === 'fidelity' ? 'Fidelity price' : <Change v={p.dayChangePct} />) : bond ? 'Fidelity price' : ''}</span>
        </>
      )
      case 'value': return <><Tick value={p.value} step={1}>{money(p.value)}</Tick>{hasValues && <span className="cell-sub">{p.weight !== null ? `${(p.weight * 100).toFixed(1)}%` : '—'}</span>}</>
      case 'gain': return <Gain value={p.gain} fraction={p.gainPct} />
      case 'spy': {
        const v = ahead(p)
        return v === null ? <span className="ui-muted">—</span> : <span className={v >= 0 ? 'ui-up' : 'ui-down'}>{v >= 0 ? '+' : '−'}{Math.abs(v * 100).toFixed(1)} pts</span>
      }
      case 'bought': {
        const since = boughtOn(p)
        if (!since) return <span className="ui-muted">—</span>
        return <span className="nowrap">{day(since)}<span className="cell-sub">{p.buys && p.buys.length > 1 ? `${p.buys.length} purchases` : heldFor(since, today, 'Bought today')}</span></span>
      }
    }
  }

  const hide = (c: { phone?: boolean }) => (c.phone ? '' : 'hide-sm')
  const blank = (id: string) => <td key={id} className={hide(COLUMNS.find(c => c.id === id)!)} />

  return (
    <section className="ui-card">
      <div className="ui-card-head">
        <h2>{title}</h2>
        <div className="ui-row table-tools">
          {positions.length > 0 && (
            <>
              <SearchBox value={query} onChange={setQuery} label={`Search ${title.toLowerCase()}`} placeholder="Search" />
              <span className="hide-sm"><ColumnPicker all={all} shown={shown} toggle={toggleColumn} /></span>
              <button type="button" className="ui-btn ui-btn-ghost ui-btn-sm hide-sm" onClick={exportCsv} title="Download what’s listed as a spreadsheet"><Download size={15} /> CSV</button>
            </>
          )}
          {canAdd && <button type="button" className="ui-btn ui-btn-secondary ui-btn-sm" onClick={() => setEditing('new')}><Plus size={15} /> Add</button>}
        </div>
      </div>
      {showSector && sectors.length > 1 && (
        <div className="ui-chips card-chips" role="group" aria-label="Filter by sector">
          <button type="button" className={`ui-chip${on ? '' : ' on'}`} aria-pressed={!on} onClick={() => setFilter('')}>All <span className="count">{positions.length}</span></button>
          {sectors.map(([s, n]) => (
            <button key={s} type="button" className={`ui-chip${on === s ? ' on' : ''}`} aria-pressed={on === s} onClick={() => setFilter(on === s ? '' : s)}>{s} <span className="count">{n}</span></button>
          ))}
        </div>
      )}
      {rows.length === 0 ? (
        positions.length === 0 ? (
          <EmptyState title="No holdings yet" action={canAdd ? <button type="button" className="ui-btn ui-btn-primary" onClick={() => setEditing('new')}><Plus size={16} /> Add a holding</button> : undefined}>
            {canImport ? 'Use Update from Fidelity to bring in every position at once.' : 'Positions appear here once a PM or a co-president adds them.'}
          </EmptyState>
        ) : (
          <EmptyState title="No holdings match" action={<button type="button" className="ui-btn ui-btn-secondary" onClick={() => { setQuery(''); setFilter('') }}>Show all holdings</button>} />
        )
      ) : (
        <div className="ui-table-wrap">
          <table className="ui-table holdings-grid">
            <thead>
              <tr>
                <SortHead id="name" label="Holding" sort={sort} onSort={toggle} />
                {columns.map(c => <SortHead key={c.id} id={c.id} label={c.id === 'value' && !hasValues ? 'Value' : c.label} numeric={c.numeric} sort={sort} onSort={toggle} className={hide(c)} />)}
                <th aria-label="Edit" className="hide-sm" />
              </tr>
            </thead>
            <tbody>
              {rows.map(p => {
                const expanded = open.has(p.id)
                const label = nameOf(p)
                const edit = canEdit(p.sector) ? () => setEditing(p) : undefined
                return (
                  <Fragment key={p.id}>
                    <tr className={`holding-row${expanded ? ' open' : ''}`} onClick={() => toggleRow(p.id)}>
                      <td>
                        <div className="holding-name">
                          <button type="button" className="holding-toggle" aria-expanded={expanded} aria-label={`${expanded ? 'Hide' : 'Show'} details for ${label}`}
                            onClick={e => { e.stopPropagation(); toggleRow(p.id) }}>
                            {expanded ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                          </button>
                          <StockLogo symbol={p.ticker} name={p.name} type={p.asset_type} />
                          <div style={{ minWidth: 0 }}>
                            <strong>{label}</strong>
                            <span className="cell-sub holding-sub">{holdingNote(p)}</span>
                          </div>
                        </div>
                      </td>
                      {columns.map(c => <td key={c.id} className={`${c.numeric ? 'num ' : ''}${hide(c)}`}>{cell(p, c.id)}</td>)}
                      <td style={{ width: 44 }} className="hide-sm">
                        {edit && (
                          <button type="button" className="ui-btn ui-btn-ghost ui-btn-sm ui-btn-icon" aria-label={`Edit ${label}`} onClick={e => { e.stopPropagation(); edit() }}>
                            <Pencil size={15} />
                          </button>
                        )}
                      </td>
                    </tr>
                    {expanded && (
                      <tr className="holding-detail">
                        <td colSpan={columns.length + 2}><HoldingDetails p={p} spy={spy[p.id] ?? null} today={today} onEdit={edit} /></td>
                      </tr>
                    )}
                  </Fragment>
                )
              })}
            </tbody>
            {hasValues && (
              <tfoot>
                {showCash && (
                  <tr>
                    <td><div className="holding-name"><span className="holding-toggle" aria-hidden /><StockLogo symbol={null} name="Cash" type="cash" /><div><strong>Cash</strong><span className="cell-sub">Money market</span></div></div></td>
                    {columns.map(c => (c.id === 'value' ? <td key={c.id} className="num">{money(cash)}<span className="cell-sub">{grand ? `${((cash / grand) * 100).toFixed(1)}%` : ''}</span></td> : blank(c.id)))}
                    <td className="hide-sm" />
                  </tr>
                )}
                <tr>
                  <td><div className="holding-name"><span className="holding-toggle" aria-hidden /><strong>Total</strong></div></td>
                  {columns.map(c => (c.id === 'value' ? <td key={c.id} className="num"><Tick value={grand} step={1}>{money(grand)}</Tick><span className="cell-sub">{(weight * 100).toFixed(1)}%</span></td>
                    : c.id === 'gain' ? <td key={c.id} className="num"><Gain value={withGain.length ? gain : null} fraction={cost ? gain / cost : null} /></td>
                    : blank(c.id)))}
                  <td className="hide-sm" />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      )}
      {canImport && unlisted > 0 && (
        <p className="ui-card-foot ui-hint">
          {unlisted === positions.filter(p => p.ticker).length ? 'Only first purchase dates are listed so far.' : `${unlisted} holding${unlisted === 1 ? ' has' : 's have'} changed since the last activity file.`}{' '}
          To show every purchase, add Fidelity’s History file with Update from Fidelity.
        </p>
      )}
      {editing && (
        <HoldingForm
          holding={editing === 'new' ? null : editing}
          sectorOptions={canManageAll ? sectorOptions : sectorOptions.filter(s => editableSectors.includes(s))}
          allowPortfolioLevel={canManageAll}
          canDelete={canManageAll}
          defaultSector={on && on !== PORTFOLIO_LEVEL && canEdit(on) ? on : (canManageAll ? sectorOptions[0] : editableSectors[0])}
          onClose={() => setEditing(null)}
        />
      )}
    </section>
  )
}
