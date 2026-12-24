'use client'
// Portfolio → Heatmap: every holding as a tile sized by its value and grouped
// by sector, colored by its move over a window (today, 1W … 3Y). Two views:
//   Market    — each stock's price change over the window, whenever FIG bought
//               it, to see where the holdings have been trending.
//   Portfolio — FIG's own returns: today's gain or loss, the window's return
//               only if FIG is known to have held the stock for all of it (with
//               no purchase date on file, only since it was first recorded in
//               the portal), and since bought.
// Each tile also prints its change, so color is never the only cue; a tile
// with nothing to show for the view (a window that began before FIG bought it,
// no price history that far back) is striped. Returns run from the close at
// the window's start to the live price, so they move with the market. "PNG"
// saves the view on screen as an image.
// Arrangement: Normal groups tiles by sector and sizes them by value; Winners &
// Losers splits the map in half, gainers on one side and decliners on the
// other, each sized by how big its return is. Either can show just one sector.
import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { Download } from 'lucide-react'
import { squarify, type Tile } from '@/lib/treemap'
import { day, money, pct, priceTime, todayET } from '@/lib/format'
import { PORTFOLIO_LEVEL } from '@/lib/portfolio'
import { PORTFOLIO_EDITORS } from '@/lib/roles'
import { PERIODS, isPeriod, type PeriodBases, type PeriodId } from '@/lib/periods'
import { usePortfolio } from './LivePortfolio'

export type HeatItem = {
  id: string
  label: string
  name: string
  sector: string
  ticker: string | null
  /** Live price per share. */
  price: number | null
  /** The earliest day FIG is known to have held it: the purchase date, or if
   *  none is on file, the day it first appeared in the portal. */
  heldSince: string | null
  /** heldSince is a real purchase date (not just when it was first recorded). */
  dated: boolean
  value: number | null
  weight: number | null
  /** FIG's move today: from yesterday's close, or from the purchase if bought today. */
  day: number | null
  dayChange: number | null
  /** The stock's own move today, from yesterday's close. */
  marketDay: number | null
  total: number | null
  cost: number | null
  gain: number | null
}

type View = 'market' | 'portfolio'
type Mode = 'day' | PeriodId | 'total'

const VIEWS: { id: View; label: string; hint: string }[] = [
  { id: 'market', label: 'Market', hint: 'How each stock’s price has moved, whenever FIG bought it' },
  { id: 'portfolio', label: 'Portfolio', hint: 'FIG’s own returns, from when it bought each holding' },
]

const MODES: { id: Mode; label: string }[] = [
  { id: 'day', label: 'Today' },
  ...PERIODS.map(p => ({ id: p.id as Mode, label: p.label })),
  { id: 'total', label: 'Since bought' },
]
/** "Since bought" is about FIG's purchases, so only the Portfolio view has it. */
const modesFor = (view: View) => (view === 'market' ? MODES.filter(m => m.id !== 'total') : MODES)

type Arrange = 'normal' | 'split'
const ARRANGES: { id: Arrange; label: string; hint: string }[] = [
  { id: 'normal', label: 'Normal', hint: 'Grouped by sector, sized by value' },
  { id: 'split', label: 'Winners & Losers', hint: 'Gainers on one side, decliners on the other, sized by how big the move is' },
]

/** Color steps per window: longer windows need wider bands. */
const SCALE: Record<Mode, number[]> = {
  day: [0.005, 0.01, 0.02, 0.03],
  '1W': [0.01, 0.025, 0.05, 0.08],
  '1M': [0.02, 0.05, 0.1, 0.15],
  '3M': [0.03, 0.08, 0.15, 0.25],
  '6M': [0.05, 0.1, 0.2, 0.35],
  YTD: [0.05, 0.15, 0.3, 0.5],
  '3Y': [0.1, 0.3, 0.6, 1],
  total: [0.05, 0.15, 0.3, 0.6],
}
// Light → strong. The two strong steps carry white text (≥ 4.5:1).
const UP = ['#d3efda', '#8fd1a2', '#2b7f45', '#1b6332']
const DOWN = ['#f8d3cf', '#f0a19a', '#c43c33', '#9e2219']
const FLAT = '#e4e6ec'
// No move for this view (not held for the whole window, no price history):
// light diagonal stripes, so it never reads as "flat".
const NONE = ['#f2f3f6', '#e5e7ed']
const HATCH = `repeating-linear-gradient(135deg, ${NONE[0]} 0 5px, ${NONE[1]} 5px 10px)`
const INK = 'var(--ui-ink)'
const MUTED = 'var(--ui-muted)'

function colors(v: number | null, mode: Mode): { bg: string; fg: string; none?: true } {
  if (v === null || !Number.isFinite(v)) return { bg: HATCH, fg: MUTED, none: true }
  let i = -1
  for (let s = 0; s < SCALE[mode].length; s++) if (Math.abs(v) >= SCALE[mode][s]) i = s
  if (i < 0) return { bg: FLAT, fg: INK }
  return { bg: (v > 0 ? UP : DOWN)[i], fg: i >= 2 ? '#fff' : INK }
}

const signed = (v: number | null, digits = 2) => (v === null || !Number.isFinite(v) ? '—' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v * 100).toFixed(digits)}%`)
const scaleLabel = (v: number, mode: Mode) => `${(v * 100).toFixed(mode === 'day' || mode === '1W' ? 1 : 0)}%`

/** What the colors mean, finishing "color is …". */
function describe(view: View, mode: Mode) {
  const over = PERIODS.find(p => p.id === mode)?.over
  if (view === 'market') return mode === 'day' ? 'each stock’s price move today' : `each stock’s price change ${over}`
  if (mode === 'day') return 'FIG’s gain or loss today'
  if (mode === 'total') return 'FIG’s return since buying each holding'
  return `FIG’s return ${over}`
}

/** Why some tiles are striped, for the note under the color scale. */
function stripeNote(view: View, mode: Mode) {
  if (mode === 'day') return 'Striped: no live market price (bonds are priced from Fidelity).'
  if (mode === 'total') return 'Striped: no cost basis on record.'
  return view === 'portfolio'
    ? 'Striped: FIG didn’t hold it for this whole window (or its purchase date isn’t on file), or there’s no price history that far back.'
    : 'Striped: no market price history that far back.'
}

/** What box size means, starting the description line. */
function sizeText(split: boolean, stacked: boolean) {
  if (!split) return 'Box size is the position’s value'
  return `Winners ${stacked ? 'on top, losers below' : 'on the left, losers on the right'}; box size is how big each move is`
}

/** Winners & Losers leaves out holdings with no move for the window. */
function hiddenNote(n: number) {
  return `${n} holding${n === 1 ? '' : 's'} with no move here (n/a or unchanged) ${n === 1 ? 'isn’t' : 'aren’t'} shown.`
}

/** A holding's move in the chosen view and window, its dollar change, and why it has none. */
type Move = { v: number | null; change: number | null; note: string | null }

function moveOf(i: HeatItem, view: View, mode: Mode, bases: PeriodBases | null): Move {
  const none = (note: string | null): Move => ({ v: null, change: null, note })
  // Dollar change implied by a return on today's value (for the sector totals).
  const fromValue = (v: number): Move => ({ v, change: i.value !== null ? i.value - i.value / (1 + v) : null, note: null })
  if (!i.ticker && mode !== 'total') return none('No market price for this holding')
  if (mode === 'day') {
    if (view === 'market') return i.marketDay !== null ? fromValue(i.marketDay) : none('No live price right now')
    return i.day !== null ? { v: i.day, change: i.dayChange, note: null } : none('No live price right now')
  }
  if (mode === 'total') return i.total !== null ? { v: i.total, change: i.gain, note: null } : none('No cost basis on record')
  if (!bases) return none(null)
  // Portfolio: FIG's return only for windows it's known to have held the stock
  // for all of. Without a purchase date, that's since it first appeared in the
  // portal; a missing date never counts as "held all along".
  if (view === 'portfolio') {
    if (!i.heldSince) return none('No purchase date on file')
    if (i.heldSince > bases.starts[mode]) {
      return none(i.dated
        ? `Bought ${day(i.heldSince)}, after this window began`
        : `No purchase date on file; first recorded ${day(i.heldSince)}, after this window began`)
    }
  }
  const base = bases.closes[i.ticker!.toUpperCase()]?.[mode]
  if (base === undefined) return none('Price history didn’t load')
  if (base === null || base <= 0) return none('No price history that far back')
  if (i.price === null) return none('No live price right now')
  return fromValue(i.price / base - 1)
}

/** A group of tiles: a sector, or (Winners & Losers) one of the two halves. */
type Sector = { sector: string; label?: string; empty?: string; items: HeatItem[]; value: number; move: number | null }
type Laid = Tile<Sector> & { head: number; tiles: Tile<HeatItem>[] }

/** Lays out the groups (sized by their value), or with `split`, as two equal
 *  halves side by side ("columns") or stacked ("rows"). */
function layoutMap(sectors: Sector[], w: number, h: number, weightOf: (i: HeatItem) => number, split?: 'columns' | 'rows'): Laid[] {
  if (!w || !h) return []
  const GAP = 8
  const boxes: Tile<Sector>[] = split
    ? sectors.map((s, i) => split === 'columns'
      ? { x: i * ((w + GAP) / 2), y: 0, w: (w - GAP) / 2, h, data: s }
      : { x: 0, y: i * ((h + GAP) / 2), w, h: (h - GAP) / 2, data: s })
    : squarify(sectors.map(s => ({ weight: s.value, data: s })), { x: 0, y: 0, w, h })
  return boxes.map(t => {
    const head = t.h > 64 && t.w > 84 ? 20 : 0
    const inner = { x: t.x + 1, y: t.y + head + 1, w: Math.max(0, t.w - 2), h: Math.max(0, t.h - head - 2) }
    return { ...t, head, tiles: squarify(t.data.items.map(i => ({ weight: weightOf(i), data: i })), inner) }
  })
}

/** Shrinks labels to fit; a box too small for a readable label shows details on hover/tap. */
function labelFit(label: string, w: number, h: number) {
  const fit = Math.min(22, (w - 6) / (label.length * 0.62), h / 2.4)
  const size = Math.max(10, fit)
  const showTicker = fit >= 9 && h >= 14
  return { size, moveSize: Math.max(10, size * 0.62), showTicker, showMove: showTicker && w >= 38 && h >= 30 }
}

// Starting prices, kept for the browser session (they don't change during the day).
const basesCache = new Map<string, { data: PeriodBases; at: number; complete: boolean }>()

/** The heatmap of the live portfolio, inside <LivePortfolio>. */
export function LivePortfolioHeatmap() {
  const portfolio = usePortfolio()
  const items = useMemo(() => portfolio.positions.map((p): HeatItem => ({
    id: p.id, label: p.ticker ?? p.name, name: p.name, sector: p.sector ?? PORTFOLIO_LEVEL,
    ticker: p.ticker, price: p.ticker ? p.price : null,
    heldSince: p.purchased_on ?? (p.created_at ? p.created_at.slice(0, 10) : null), dated: Boolean(p.purchased_on),
    value: p.value, weight: p.weight, day: p.dayChangePct, dayChange: p.dayChange, marketDay: p.marketDayPct,
    total: p.gainPct, cost: p.cost, gain: p.gain,
  })), [portfolio])
  return <PortfolioHeatmap items={items} sized={portfolio.hasValues} quotedAt={portfolio.quotedAt} />
}

function PortfolioHeatmap({ items: all, sized, quotedAt = null }: { items: HeatItem[]; sized: boolean; quotedAt?: number | null }) {
  const [picked, setPicked] = useState('')
  const names = useMemo(() => [...new Set(all.map(i => i.sector))].sort((a, b) => Number(a === PORTFOLIO_LEVEL) - Number(b === PORTFOLIO_LEVEL) || a.localeCompare(b)), [all])
  const only = names.includes(picked) ? picked : ''
  const items = useMemo(() => (only ? all.filter(i => i.sector === only) : all), [all, only])
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const [view, setView] = useState<View>('market')
  const [mode, setMode] = useState<Mode>('day')
  const [arrange, setArrange] = useState<Arrange>('normal')
  const [hover, setHover] = useState<{ id: string; x: number; y: number } | null>(null)
  const [loaded, setLoaded] = useState<{ key: string; data: PeriodBases } | null>(null)
  const [loading, setLoading] = useState<'idle' | 'loading' | 'error'>('idle')
  const [attempt, setAttempt] = useState(0)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!box.current) return
    const ro = new ResizeObserver(entries => setWidth(Math.floor(entries[0].contentRect.width)))
    ro.observe(box.current)
    return () => ro.disconnect()
  }, [])

  // Starting prices for the 1W … 3Y windows, fetched the first time one is picked.
  const symbols = useMemo(() => [...new Set(all.map(i => i.ticker?.trim().toUpperCase()).filter((s): s is string => Boolean(s)))].sort().join(','), [all])
  const period = isPeriod(mode)
  useEffect(() => {
    if (!period || !symbols) return
    const today = todayET()
    const key = `${today}|${symbols}`
    const hit = basesCache.get(key)
    if (hit && (hit.complete || Date.now() - hit.at < 60_000)) { setLoaded({ key, data: hit.data }); setLoading('idle'); return }
    let cancelled = false
    setLoading('loading')
    fetch(`/api/period-bases?d=${today}&symbols=${encodeURIComponent(symbols)}`)
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((data: PeriodBases) => {
        basesCache.set(key, { data, at: Date.now(), complete: symbols.split(',').every(s => s in data.closes) })
        if (cancelled) return
        setLoaded({ key, data })
        setLoading('idle')
      })
      .catch(() => { if (!cancelled) setLoading('error') })
    return () => { cancelled = true }
  }, [period, symbols, attempt])
  const bases = loaded && loaded.key.endsWith(`|${symbols}`) ? loaded.data : null

  const height = width ? (width < 640 ? Math.round(width * 1.3) : Math.round(Math.min(640, Math.max(440, width * 0.56)))) : 0

  const moves = useMemo(() => new Map(items.map(i => [i.id, moveOf(i, view, mode, bases)])), [items, view, mode, bases])
  const move = (i: HeatItem) => moves.get(i.id) ?? { v: null, change: null, note: null }
  const ready = !period || Boolean(bases)
  const split = arrange === 'split'
  // Normal: sized by value. Winners & Losers: sized by how big the move is.
  const weightOf = (i: HeatItem) => (split ? Math.abs(moves.get(i.id)?.v ?? 0) : sized ? i.value ?? 0 : 1)

  const sectors: Sector[] = useMemo(() => {
    // Dollar change over dollars at the start, for the holdings that have a move.
    const combined = (list: HeatItem[]) => {
      let change = 0, base = 0
      for (const i of list) {
        const m = moves.get(i.id)
        if (!m || m.v === null || m.change === null || i.value === null) continue
        change += m.change
        base += i.value - m.change
      }
      return base > 0 ? change / base : null
    }
    const group = (sector: string, list: HeatItem[], extra: Partial<Sector> = {}): Sector =>
      ({ sector, items: list, value: list.reduce((s, i) => s + weightOf(i), 0), move: combined(list), ...extra })
    if (split) {
      const winners = items.filter(i => (moves.get(i.id)?.v ?? 0) > 0)
      const losers = items.filter(i => (moves.get(i.id)?.v ?? 0) < 0)
      return [
        group('Winners', winners, { label: `Winners · ${winners.length}`, empty: ready ? 'No gainers' : undefined }),
        group('Losers', losers, { label: `Losers · ${losers.length}`, empty: ready ? 'No decliners' : undefined }),
      ]
    }
    const map = new Map<string, HeatItem[]>()
    for (const i of items) if (weightOf(i) > 0) map.set(i.sector, [...(map.get(i.sector) ?? []), i])
    return [...map.entries()].map(([sector, list]) => group(sector, list))
    // weightOf depends on `split`, `sized` and `moves`
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, moves, sized, split, ready])

  // Winners & Losers: side by side, or stacked on a phone.
  const splitDir = split ? (width && width < 640 ? 'rows' : 'columns') : undefined
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const layout = useMemo(() => layoutMap(sectors, width, height, weightOf, splitDir), [sectors, width, height, splitDir])

  const shown = items.filter(i => weightOf(i) > 0)
  // Striped tiles (once the window's prices are in, so "loading" doesn't count).
  const gray = !split && ready ? shown.filter(i => move(i).v === null).length : 0
  // Winners & Losers leaves out holdings with no move (n/a, or exactly unchanged).
  const hidden = split && ready ? items.filter(i => !move(i).v).length : 0
  // Portfolio windows FIG can't vouch for because the purchase date is missing.
  const undated = view === 'portfolio' && period && ready ? items.filter(i => move(i).note?.startsWith('No purchase date')).length : 0
  const tipItem = hover ? items.find(i => i.id === hover.id) ?? null : null

  function pickView(next: View) {
    setView(next)
    if (next === 'market' && mode === 'total') setMode('day')
  }

  function show(item: HeatItem, e: { clientX: number; clientY: number } | null, tile?: Tile<HeatItem>) {
    const rect = box.current?.getBoundingClientRect()
    if (!rect) return
    const x = e ? e.clientX - rect.left : (tile ? tile.x + tile.w / 2 : 0)
    const y = e ? e.clientY - rect.top : (tile ? tile.y + tile.h / 2 : 0)
    setHover({ id: item.id, x, y })
  }

  async function savePng() {
    if (!box.current) return
    setSaving(true)
    try {
      const blob = await drawPng({
        sectors, view, mode, split, weightOf, move, gray, hidden, only,
        font: getComputedStyle(box.current).fontFamily || 'sans-serif',
        asOf: priceTime(quotedAt), today: todayET(),
      })
      if (!blob) return
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = `fig-heatmap-${view}-${mode === 'day' ? 'today' : mode === 'total' ? 'since-bought' : mode.toLowerCase()}${split ? '-winners-losers' : ''}${only ? `-${only.toLowerCase().replace(/[^a-z]+/g, '-')}` : ''}-${todayET()}.png`
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 1000)
    } finally {
      setSaving(false)
    }
  }

  const scale = SCALE[mode]
  const modeLabel = MODES.find(m => m.id === mode)!.label

  return (
    <section className="ui-card">
      <div className="ui-card-head heatmap-head">
        <div style={{ minWidth: 0 }}>
          <h2>Holdings heatmap</h2>
          <p>{sizeText(split, splitDir === 'rows')}; color is {describe(view, mode)}.</p>
        </div>
        <button type="button" className="ui-btn ui-btn-ghost ui-btn-sm heatmap-png" onClick={savePng}
          disabled={saving || layout.length === 0 || (period && !bases)} title="Download this heatmap as a PNG image">
          <Download size={15} /> PNG
        </button>
      </div>
      <div className="ui-card-body">
        <div className="heatmap-controls">
          <div className="ui-segmented heatmap-views" role="group" aria-label="View">
            {VIEWS.map(v => (
              <button key={v.id} type="button" className={view === v.id ? 'on' : ''} aria-pressed={view === v.id} title={v.hint} onClick={() => pickView(v.id)}>{v.label}</button>
            ))}
          </div>
          <div className="ui-segmented heatmap-modes" role="group" aria-label="Time window">
            {modesFor(view).map(m => (
              <button key={m.id} type="button" className={mode === m.id ? 'on' : ''} aria-pressed={mode === m.id} onClick={() => setMode(m.id)}>{m.label}</button>
            ))}
          </div>
          <select className="ui-select ui-select-sm heatmap-sectors" aria-label="Sector" value={only} onChange={e => { setPicked(e.target.value); setHover(null) }}>
            <option value="">All sectors</option>
            {names.map(s => <option key={s} value={s}>{s}</option>)}
          </select>
          <div className="ui-segmented heatmap-arrange" role="group" aria-label="Arrangement">
            {ARRANGES.map(a => (
              <button key={a.id} type="button" className={arrange === a.id ? 'on' : ''} aria-pressed={arrange === a.id} title={a.hint} onClick={() => setArrange(a.id)}>{a.label}</button>
            ))}
          </div>
        </div>
        {!sized && !split && (
          <p className="ui-hint" style={{ marginBottom: 10 }}>
            Boxes are all the same size until share counts are in. The {PORTFOLIO_EDITORS} can add them with Update from Fidelity.
          </p>
        )}
        {undated > 0 && (
          <p className="ui-hint" style={{ marginBottom: 10 }}>
            {undated} holding{undated === 1 ? ' has' : 's have'} no purchase date, so this view only counts {undated === 1 ? 'it' : 'them'} from when {undated === 1 ? 'it was' : 'they were'} first
            recorded in the portal. Add dates with the pencil on the <Link href="/portal/portfolio?tab=holdings" className="ui-link">Holdings</Link> tab,
            or drop Fidelity&apos;s activity history into Update from Fidelity.
          </p>
        )}
        {period && loading === 'loading' && !bases && <p className="ui-hint" style={{ marginBottom: 10 }}>Loading {modeLabel} returns…</p>}
        {period && loading === 'error' && !bases && (
          <p className="ui-hint" style={{ marginBottom: 10 }}>
            Price history didn&apos;t load. <button type="button" className="ui-link" onClick={() => setAttempt(a => a + 1)}>Try again</button>
          </p>
        )}
        <div ref={box} className="heatmap" style={{ height: height || 440 }} onMouseLeave={() => setHover(null)}
          role="group" aria-label={`Holdings colored by ${describe(view, mode)}`}>
          {layout.map(s => (
            <div key={s.data.sector} className="heatmap-sector" style={{ left: s.x, top: s.y, width: s.w, height: s.h }}>
              {s.head > 0 && (
                <div className="heatmap-sector-head" style={{ height: s.head }}>
                  <span>{s.data.label ?? s.data.sector}</span>
                  <span>{signed(s.data.move, 1)}</span>
                </div>
              )}
              {s.tiles.length === 0 && s.data.empty && <div className="heatmap-empty">{s.data.empty}</div>}
              {s.tiles.map(t => {
                const m = move(t.data)
                const c = colors(m.v, mode)
                const w = t.w - 2, h = t.h - 2
                const f = labelFit(t.data.label, w, h)
                return (
                  <button key={t.data.id} type="button" className="heatmap-tile"
                    style={{ left: t.x - s.x + 1, top: t.y - s.y + 1, width: Math.max(0, w), height: Math.max(0, h), background: c.bg, color: c.fg }}
                    aria-label={`${t.data.label}, ${t.data.name}. ${t.data.weight !== null ? `${(t.data.weight * 100).toFixed(1)}% of the portfolio. ` : ''}${modeLabel} ${m.note ?? signed(m.v)}.`}
                    onMouseMove={e => show(t.data, e)} onFocus={() => show(t.data, null, t)} onBlur={() => setHover(null)}
                    onClick={e => show(t.data, e.detail ? e : null, t)}>
                    {f.showTicker && <span className="heatmap-ticker" style={{ fontSize: f.size }}>{t.data.label}</span>}
                    {f.showMove && <span className="heatmap-move" style={{ fontSize: f.moveSize }}>{signed(m.v)}</span>}
                  </button>
                )
              })}
            </div>
          ))}
          {hover && tipItem && (
            <div className="heatmap-tip" style={{ left: Math.min(Math.max(8, hover.x + 14), Math.max(8, width - 236)), top: Math.min(hover.y + 14, Math.max(8, (height || 440) - 170)) }}>
              <div className="heatmap-tip-head"><strong>{tipItem.label}</strong><span>{tipItem.sector}</span></div>
              <div className="heatmap-tip-name">{tipItem.name}</div>
              {view === 'market' ? (
                <dl>
                  <div><dt>Value</dt><dd>{money(tipItem.value)}{tipItem.weight !== null ? ` · ${(tipItem.weight * 100).toFixed(1)}%` : ''}</dd></div>
                  <div><dt>Price</dt><dd>{tipItem.price !== null ? money(tipItem.price, true) : '—'}</dd></div>
                  <div><dt>Today</dt><dd>{signed(tipItem.marketDay)}</dd></div>
                  {period && <div><dt>{modeLabel}</dt><dd>{signed(move(tipItem).v)}</dd></div>}
                </dl>
              ) : (
                <dl>
                  <div><dt>Value</dt><dd>{money(tipItem.value)}{tipItem.weight !== null ? ` · ${(tipItem.weight * 100).toFixed(1)}%` : ''}</dd></div>
                  <div><dt>Today</dt><dd>{signed(tipItem.day)}{tipItem.dayChange !== null ? ` (${tipItem.dayChange >= 0 ? '+' : '−'}${money(Math.abs(tipItem.dayChange))})` : ''}</dd></div>
                  {period && <div><dt>{modeLabel}</dt><dd>{signed(move(tipItem).v)}</dd></div>}
                  <div><dt>Since bought</dt><dd>{tipItem.total !== null ? pct(tipItem.total) : '—'}</dd></div>
                </dl>
              )}
              {move(tipItem).note && <p className="heatmap-tip-note">{move(tipItem).note}</p>}
            </div>
          )}
        </div>
        <div className="heatmap-legend" aria-label="Color scale">
          {[...DOWN].reverse().map((bg, i) => <span key={`d${i}`} style={{ background: bg, color: i < 2 ? '#fff' : INK }}>{`−${scaleLabel(scale[scale.length - 1 - i], mode)}`}</span>)}
          <span style={{ background: FLAT }}>0</span>
          {UP.map((bg, i) => <span key={`u${i}`} style={{ background: bg, color: i >= 2 ? '#fff' : INK }}>{`+${scaleLabel(scale[i], mode)}`}</span>)}
          {gray > 0 && <span style={{ background: HATCH, color: MUTED }}>n/a</span>}
        </div>
        <p className="ui-hint" style={{ marginTop: 8 }}>
          {gray > 0 && <>{stripeNote(view, mode)} </>}
          {hidden > 0 && <>{hiddenNote(hidden)} </>}
          Hover or tap a box for details.{split ? ' ' : ' Cash and holdings without a value aren’t shown. '}Full numbers are on the <Link href="/portal/portfolio?tab=holdings" className="ui-link">Holdings</Link> tab.
        </p>
      </div>
    </section>
  )
}

/* ---------- PNG export ---------- */

/** Draws the heatmap as it looks on screen (at a fixed 1200 px wide) onto a
 *  canvas: title, the boxes, the color scale and a footer. */
async function drawPng({ sectors, view, mode, split, weightOf, move, gray, hidden, only, font, asOf, today }: {
  sectors: Sector[]
  view: View
  mode: Mode
  split: boolean
  hidden: number
  /** The sector shown, if it's just one. */
  only: string
  weightOf: (i: HeatItem) => number
  move: (i: HeatItem) => Move
  gray: number
  font: string
  asOf: string | null
  today: string
}): Promise<Blob | null> {
  await document.fonts?.ready
  const css = getComputedStyle(document.documentElement)
  const ink = css.getPropertyValue('--ui-ink').trim() || '#1a1a2e'
  const muted = css.getPropertyValue('--ui-muted').trim() || '#6b7280'
  const paint = (c: string) => (c === INK ? ink : c === MUTED ? muted : c)

  const W = 1200, MAP_H = 660, PAD = 32, HEAD = 76, LEGEND = 26
  const NOTE = gray > 0 || hidden > 0 ? 22 : 0
  const H = PAD + HEAD + MAP_H + 16 + LEGEND + NOTE + 40
  const k = 2 // retina
  const canvas = document.createElement('canvas')
  canvas.width = (W + PAD * 2) * k
  canvas.height = H * k
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.scale(k, k)
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, W + PAD * 2, H)

  // The striped fill for boxes with no move, drawn at full resolution.
  const S = 10 * k
  const stripe = document.createElement('canvas')
  stripe.width = stripe.height = S
  const sc = stripe.getContext('2d')!
  sc.fillStyle = NONE[0]
  sc.fillRect(0, 0, S, S)
  sc.strokeStyle = NONE[1]
  sc.lineWidth = 3.5 * k
  for (const off of [-S, 0, S]) { sc.beginPath(); sc.moveTo(off, S); sc.lineTo(off + S, 0); sc.stroke() }
  const hatch = ctx.createPattern(stripe, 'repeat') ?? NONE[0]
  if (typeof hatch !== 'string' && typeof DOMMatrix !== 'undefined') hatch.setTransform(new DOMMatrix().scale(1 / k))
  const fill = (c: { bg: string; none?: true }) => (c.none ? hatch : c.bg)
  ctx.textBaseline = 'alphabetic'
  ctx.textAlign = 'left'

  // Title and what the colors mean.
  ctx.fillStyle = ink
  ctx.font = `700 24px ${font}`
  ctx.fillText(`FIG holdings heatmap · ${view === 'market' ? 'Market' : 'Portfolio'} view${split ? ' · Winners & Losers' : ''}${only ? ` · ${only}` : ''}`, PAD, PAD + 24)
  ctx.fillStyle = muted
  ctx.font = `500 14px ${font}`
  const when = `${day(today)}${asOf ? ` · prices as of ${asOf}` : ''}`
  const size = sizeText(split, false)
  ctx.fillText(`${size.charAt(0).toUpperCase()}${size.slice(1)}; color is ${describe(view, mode)} · ${when}`, PAD, PAD + 50)

  // The map.
  const top = PAD + HEAD
  const round = (x: number, y: number, w: number, h: number, r: number) => {
    ctx.beginPath()
    if (typeof ctx.roundRect === 'function') ctx.roundRect(x, y, w, h, r)
    else ctx.rect(x, y, w, h)
  }
  for (const s of layoutMap(sectors, W, MAP_H, weightOf, split ? 'columns' : undefined)) {
    const sx = PAD + s.x, sy = top + s.y
    if (s.head > 0) {
      ctx.save()
      ctx.beginPath(); ctx.rect(sx, sy, s.w, s.head); ctx.clip()
      ctx.textBaseline = 'middle'
      ctx.font = `700 11px ${font}`
      ctx.fillStyle = ink
      ctx.textAlign = 'left'
      ctx.fillText((s.data.label ?? s.data.sector).toUpperCase(), sx + 6, sy + s.head / 2)
      ctx.fillStyle = muted
      ctx.textAlign = 'right'
      ctx.fillText(signed(s.data.move, 1), sx + s.w - 6, sy + s.head / 2)
      ctx.restore()
    }
    if (s.tiles.length === 0 && s.data.empty) {
      ctx.save()
      ctx.fillStyle = muted
      ctx.font = `500 15px ${font}`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(s.data.empty, sx + s.w / 2, sy + s.h / 2)
      ctx.restore()
    }
    for (const t of s.tiles) {
      const m = move(t.data)
      const c = colors(m.v, mode)
      const x = PAD + t.x + 1, y = top + t.y + 1, w = t.w - 2, h = t.h - 2
      if (w <= 0 || h <= 0) continue
      ctx.fillStyle = fill(c)
      round(x, y, w, h, 3)
      ctx.fill()
      const f = labelFit(t.data.label, w, h)
      if (!f.showTicker) continue
      ctx.save()
      ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip()
      ctx.fillStyle = paint(c.fg)
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      const block = 1.1 * f.size + (f.showMove ? 1.1 * f.moveSize : 0)
      const y0 = y + h / 2 - block / 2
      ctx.font = `700 ${f.size}px ${font}`
      ctx.fillText(t.data.label, x + w / 2, y0 + 0.55 * f.size)
      if (f.showMove) {
        ctx.globalAlpha = 0.92
        ctx.font = `600 ${f.moveSize}px ${font}`
        ctx.fillText(signed(m.v), x + w / 2, y0 + 1.1 * f.size + 0.55 * f.moveSize)
      }
      ctx.restore()
    }
  }

  // Color scale.
  const scale = SCALE[mode]
  const cells: { bg: string | CanvasPattern; fg: string; text: string }[] = [
    ...[...DOWN].reverse().map((bg, i) => ({ bg, fg: i < 2 ? '#fff' : ink, text: `−${scaleLabel(scale[scale.length - 1 - i], mode)}` })),
    { bg: FLAT, fg: ink, text: '0' },
    ...UP.map((bg, i) => ({ bg, fg: i >= 2 ? '#fff' : ink, text: `+${scaleLabel(scale[i], mode)}` })),
    ...(gray > 0 ? [{ bg: hatch, fg: muted, text: 'n/a' }] : []),
  ]
  const ly = top + MAP_H + 16
  const cw = (W - 2 * (cells.length - 1)) / cells.length
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = `600 12px ${font}`
  cells.forEach((cell, i) => {
    const x = PAD + i * (cw + 2)
    ctx.fillStyle = cell.bg
    round(x, ly, cw, LEGEND, 3)
    ctx.fill()
    ctx.fillStyle = cell.fg
    ctx.fillText(cell.text, x + cw / 2, ly + LEGEND / 2)
  })

  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  ctx.font = `500 12px ${font}`
  ctx.fillStyle = muted
  if (gray > 0) ctx.fillText(stripeNote(view, mode), PAD, ly + LEGEND + 18)
  else if (hidden > 0) ctx.fillText(hiddenNote(hidden), PAD, ly + LEGEND + 18)
  ctx.fillText('Fairfield Investment Group', PAD, H - PAD + 10)

  return new Promise(resolve => canvas.toBlob(resolve, 'image/png'))
}
