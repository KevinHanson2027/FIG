'use client'
// One price chart, for a market or a stock: pick how far back it goes, point at
// it (or use the arrow keys) to read it, compare it with an index, or read it as
// a table. The history comes from /api/history and the line ends at the live
// price. For FIG's own stocks it also shows each purchase and the average cost.
import { useEffect, useMemo, useState } from 'react'
import { Table2 } from 'lucide-react'
import { TZ, marketHours, money, num } from '@/lib/format'
import { BENCHMARKS, keepsStockHours, showChange, showPrice, type MarketItem, type Unit } from '@/lib/markets'
import { HELD, RANGES, valuesAt, type ChartData, type RangeId } from '@/lib/ranges'
import type { Quote } from '@/lib/types'
import { VIZ } from '@/lib/viz'
import { ChartLegend, ChartTip, niceStep, useSize } from './charts'
import { Tick } from './LivePortfolio'
import { useLiveQuotes } from './live-quotes'

/** What FIG paid. `buys` are the purchases it still holds, oldest first. */
export type Held = {
  /** Average cost per share, as on Fidelity. */
  average: number | null
  since: string | null
  buys: { date: string; shares: number; cost: number }[]
}

const DAY = 86_400
const midnight = (day: string) => Date.parse(`${day}T00:00:00Z`) / 1000

/* ---------- Loading ---------- */

const kept = new Map<string, { at: number; data: ChartData }>()
const freshFor = (d: ChartData) => (d.intraday ? 55_000 : 10 * 60_000)

/** Prices for one symbol and range. Keeps showing the previous range while the next one loads. */
function useHistory(symbol: string | null, range: RangeId, from: string | null, initial: ChartData | null = null) {
  const key = symbol ? `symbol=${encodeURIComponent(symbol)}&range=${range}${from ? `&from=${from}` : ''}` : ''
  const [shown, setShown] = useState<{ key: string; data: ChartData } | null>(initial ? { key, data: initial } : null)
  const [failed, setFailed] = useState('')
  const [turn, setTurn] = useState(0)

  useEffect(() => {
    if (!key) return
    let hit = kept.get(key)
    if (!hit && initial && turn === 0 && initial.symbol === symbol && initial.range === range) kept.set(key, hit = { at: Date.now(), data: initial })
    if (hit) setShown({ key, data: hit.data })
    if (hit && Date.now() - hit.at < freshFor(hit.data)) return
    let current = true
    fetch(`/api/history?${key}`)
      .then(res => (res.ok ? res.json() : null))
      .then(body => {
        const data = (body?.chart ?? null) as ChartData | null
        if (data) kept.set(key, { at: Date.now(), data })
        if (!current) return
        if (data) { setShown({ key, data }); setFailed('') }
        else if (!hit) setFailed(key)
      })
      .catch(() => { if (current && !hit) setFailed(key) })
    return () => { current = false }
  }, [key, turn, symbol, range, initial])

  // Charts counted in minutes are read again every minute while that market may be open.
  const intraday = range === '1d' || range === '1w'
  useEffect(() => {
    if (!symbol || !intraday) return
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible' && (marketHours().refresh || !keepsStockHours(symbol))) setTurn(t => t + 1)
    }, 60_000)
    return () => window.clearInterval(id)
  }, [symbol, intraday])

  return {
    data: shown && shown.data.symbol === symbol ? shown.data : null,
    loading: Boolean(key) && shown?.key !== key,
    failed: Boolean(key) && failed === key,
    retry: () => { setFailed(''); setTurn(t => t + 1) },
  }
}

/** The history with the live price at its end. */
function withLive(data: ChartData, quote: Quote | undefined): ChartData {
  const n = data.t.length
  if (!quote?.time || quote.price === null) return data
  const now = quote.time / 1000
  // Still on yesterday's chart (a page left open overnight): the next reload brings today's.
  if (data.session && now > data.t[0] + data.session + 3600) return data
  const at = data.intraday ? now : Math.floor(now / DAY) * DAY
  if (at < data.t[n - 1]) return data
  const keep = at === data.t[n - 1] ? n - 1 : n
  return { ...data, t: [...data.t.slice(0, keep), at], p: [...data.p.slice(0, keep), quote.price] }
}

/* ---------- What gets drawn ---------- */

type View = {
  t: number[]
  lines: { name: string; color: string; values: (number | null)[] }[]
  /** Values on the axis, where `step` is the distance between two of them, and in full. */
  axis: (v: number, step: number) => string
  full: (v: number) => string
  /** A dashed line across the chart. `always`: stretch the axis to fit it. */
  level: { value: number; label: string; always: boolean } | null
  /** FIG's purchases, by the point they fall on. */
  buys: Map<number, string>
}

const places = (step: number) => Math.max(0, Math.ceil(-Math.log10(step) - 1e-9))
const signed = (v: number, digits: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v * 100).toFixed(digits)}%`

function axisPrice(v: number, step: number, unit: Unit) {
  const digits = unit === 'usd' && places(step) ? Math.max(2, places(step)) : places(step)
  const text = v.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })
  return unit === 'usd' ? `$${text}` : unit === 'cents' ? `${text}¢` : unit === 'yield' ? `${text}%` : text
}

/** The purchases that fall inside a chart, by the point that covers their day. */
function buyPoints(data: ChartData, buys: Held['buys']) {
  const out = new Map<number, string>()
  if (data.intraday) return out
  for (const b of buys) {
    const at = midnight(b.date)
    if (at < data.t[0]) continue
    let i = 0
    while (i + 1 < data.t.length && data.t[i + 1] <= at) i++
    const text = `Bought ${num(b.shares, 3)} share${b.shares === 1 ? '' : 's'} at ${money(b.cost / b.shares, true)}`
    out.set(i, out.has(i) ? `${out.get(i)}. ${text}` : text)
  }
  return out
}

function priceView(item: MarketItem, data: ChartData, held: Held | null): View {
  const average = held?.average ?? null
  return {
    t: data.t,
    lines: [{ name: 'Price', color: VIZ.series, values: data.p }],
    axis: (v, step) => axisPrice(v, step, item.unit),
    full: v => showPrice(v, item.unit),
    level: data.range === '1d' && data.before !== null ? { value: data.before, label: 'Previous close', always: true }
      : average !== null && !data.intraday ? { value: average, label: `Average cost ${money(average, true)}`, always: data.range === 'held' }
      : null,
    buys: buyPoints(data, held?.buys ?? []),
  }
}

/** Both prices as a change since the first day they share. */
function changeView(item: MarketItem, data: ChartData, other: ChartData, name: string): View | null {
  const theirs = valuesAt(data.t, other)
  const first = theirs.findIndex(v => v !== null)
  if (first < 0) return null
  const p = data.p.slice(first), o = theirs.slice(first)
  const [p0, o0] = data.range === '1d' ? [data.before ?? p[0], other.before ?? o[0]!] : [p[0], o[0]!]
  return {
    t: data.t.slice(first),
    lines: [
      { name: item.label, color: VIZ.series, values: p.map(v => v / p0 - 1) },
      { name, color: VIZ.context, values: o.map(v => (v === null ? null : v / o0 - 1)) },
    ],
    axis: (v, step) => signed(v, places(step * 100)),
    full: v => signed(v, 2),
    level: null,
    buys: new Map(),
  }
}

/** In dollars: what FIG's shares have been worth, and what the same money would be worth in an index. */
function moneyView(item: MarketItem, data: ChartData, other: ChartData, name: string, held: Held): View {
  const paid = valuesAt(held.buys.map(b => midnight(b.date)), other)
  const theirs = valuesAt(data.t, other)
  const soFar = (t: number, i: number) => held.buys.map((b, j) => ({ ...b, then: paid[j], day: midnight(b.date) })).filter(b => b.day <= t || i === data.t.length - 1)
  return {
    t: data.t,
    lines: [
      { name: `FIG’s ${item.label}`, color: VIZ.series, values: data.t.map((t, i) => soFar(t, i).reduce((s, b) => s + b.shares * data.p[i], 0) || null) },
      { name: `Same money in ${name}`, color: VIZ.context, values: data.t.map((t, i) => (theirs[i] === null ? null : soFar(t, i).reduce((s, b) => s + (b.then ? (b.cost * theirs[i]!) / b.then : 0), 0) || null)) },
    ],
    axis: v => money(v),
    full: v => money(v),
    level: null,
    buys: buyPoints(data, held.buys),
  }
}

/* ---------- Dates ---------- */

const inEt = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-US', { timeZone: TZ, ...options })
const inUtc = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', ...options })
const MOMENT = inEt({ weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
const HOUR = inEt({ hour: 'numeric' })
const HOUR_OF_DAY = inEt({ hour: 'numeric', hourCycle: 'h23' })
const WEEKDAY = inUtc({ weekday: 'short' })
const MONTH_DAY = inUtc({ month: 'short', day: 'numeric' })
const FULL_DAY = inUtc({ month: 'short', day: 'numeric', year: 'numeric' })
const MONTH = inUtc({ month: 'short' })
const MONTH_YEAR = inUtc({ month: 'short', year: 'numeric' })

function dateText(data: ChartData, t: number, last: boolean) {
  if (data.intraday) return `${MOMENT.format(t * 1000)} ET`
  if (data.step === 'month' && !last) return MONTH_YEAR.format(t * 1000)
  return `${data.step === 'week' && !last ? 'Week of ' : ''}${FULL_DAY.format(t * 1000)}`
}

type TickMark = { at: number; text: string }

/** Labels under the chart, as many as fit. `at` runs from 0 to 1. */
function timeTicks(data: ChartData, t: number[], room: number): TickMark[] {
  const n = t.length
  const at = (i: number) => (n > 1 ? i / (n - 1) : 0.5)
  if (data.session) {
    const span = Math.max(data.session, t[n - 1] - t[0])
    for (const step of [1, 2, 3, 4, 6, 12]) {
      const marks: TickMark[] = []
      for (let s = Math.ceil(t[0] / 3600) * 3600; s <= t[0] + span; s += 3600) {
        if (Number(HOUR_OF_DAY.format(s * 1000)) % step === 0) marks.push({ at: (s - t[0]) / span, text: HOUR.format(s * 1000) })
      }
      if (marks.length <= room || step === 12) return marks
    }
  }
  const starts = (key: (t: number) => string, text: (t: number) => string) => {
    const marks: TickMark[] = []
    for (let i = 0; i < n; i++) if (i === 0 ? data.intraday : key(t[i]) !== key(t[i - 1])) marks.push({ at: at(i), text: text(t[i]) })
    const every = Math.ceil(marks.length / room)
    return marks.filter((_, i) => i % every === 0)
  }
  if (data.intraday) {
    const local = (s: number) => (s + data.offset) * 1000
    return starts(s => FULL_DAY.format(local(s)), s => WEEKDAY.format(local(s)))
  }
  const days = (t[n - 1] - t[0]) / DAY
  if (days > 1100) return starts(s => String(new Date(s * 1000).getUTCFullYear()), s => String(new Date(s * 1000).getUTCFullYear()))
  if (days > 60) return starts(s => MONTH_YEAR.format(s * 1000), s => (new Date(s * 1000).getUTCMonth() === 0 ? String(new Date(s * 1000).getUTCFullYear()) : MONTH.format(s * 1000)))
  const count = Math.min(n, room, 5)
  return Array.from({ length: count }, (_, k) => Math.round((k / Math.max(1, count - 1)) * (n - 1))).map(i => ({ at: at(i), text: MONTH_DAY.format(t[i] * 1000) }))
}

/* ---------- The drawing ---------- */

const TOP = 12, BOTTOM = 28, RIGHT = 8

function Plot({ view, data, label }: { view: View; data: ChartData; label: string }) {
  const [box, { width, height }] = useSize<HTMLDivElement>()
  const [hover, setHover] = useState<number | null>(null)
  const { t, lines, level } = view
  const n = t.length

  const { lo, hi, step } = useMemo(() => {
    let low = Infinity, high = -Infinity
    for (const l of lines) for (const v of l.values) if (v !== null) { low = Math.min(low, v); high = Math.max(high, v) }
    if (level && (level.always || (level.value > low - (high - low) * 0.3 && level.value < high + (high - low) * 0.3))) {
      low = Math.min(low, level.value)
      high = Math.max(high, level.value)
    }
    if (high - low < 1e-9) { const pad = Math.abs(high) * 0.01 || 1; low -= pad; high += pad }
    const gap = niceStep(high - low)
    return { lo: Math.floor(low / gap + 1e-9) * gap, hi: Math.ceil(high / gap - 1e-9) * gap, step: gap }
  }, [lines, level])

  const grid = Array.from({ length: Math.round((hi - lo) / step) + 1 }, (_, i) => lo + i * step)
  const left = Math.max(...grid.map(v => view.axis(v, step).length)) * 6.4 + 12
  const plotW = Math.max(0, width - left - RIGHT), plotH = height - TOP - BOTTOM
  const span = data.session ? Math.max(data.session, t[n - 1] - t[0]) : 0
  const x = (i: number) => left + (span ? (t[i] - t[0]) / span : n > 1 ? i / (n - 1) : 0.5) * plotW
  const y = (v: number) => TOP + plotH - ((v - lo) / (hi - lo)) * plotH

  const paths = useMemo(() => lines.map(l => {
    let d = '', pen = false
    l.values.forEach((v, i) => {
      if (v === null) { pen = false; return }
      d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`
      pen = true
    })
    return d
  // x and y only depend on these.
  }), [lines, t, width, height, lo, hi])

  function onMove(e: React.PointerEvent<SVGRectElement>) {
    const rect = e.currentTarget.getBoundingClientRect()
    const part = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width))
    if (!span) return setHover(Math.round(part * (n - 1)))
    const at = t[0] + part * span
    let i = 0
    while (i + 1 < n && Math.abs(t[i + 1] - at) <= Math.abs(t[i] - at)) i++
    setHover(i)
  }
  function onKey(e: React.KeyboardEvent) {
    if (e.key === 'ArrowLeft') setHover(h => Math.max(0, (h ?? n) - 1))
    else if (e.key === 'ArrowRight') setHover(h => Math.min(n - 1, (h ?? -1) + 1))
    else if (e.key === 'Escape') setHover(null)
    else return
    e.preventDefault()
  }

  const at = hover !== null && hover < n ? hover : null
  const drawLevel = level && level.value >= lo && level.value <= hi ? level : null

  return (
    <div ref={box} className="chart-box">
      {width > 0 && (
        <svg width={width} height={height} role="img" aria-label={label}>
          {grid.map(v => (
            <g key={v}>
              <line x1={left} x2={left + plotW} y1={y(v)} y2={y(v)} stroke={VIZ.grid} shapeRendering="crispEdges" />
              <text x={left - 8} y={y(v)} dy="0.32em" textAnchor="end">{view.axis(v, step)}</text>
            </g>
          ))}
          {timeTicks(data, t, Math.max(2, Math.floor(plotW / 64))).map((m, i) => (
            <text key={i} x={left + m.at * plotW} y={height - 8} textAnchor={m.at < 0.04 ? 'start' : m.at > 0.96 ? 'end' : 'middle'}>{m.text}</text>
          ))}
          {drawLevel && <line x1={left} x2={left + plotW} y1={y(drawLevel.value)} y2={y(drawLevel.value)} stroke={VIZ.label} strokeDasharray="4 4" />}
          {[...lines.keys()].reverse().map(i => (
            <path key={lines[i].name} d={paths[i]} fill="none" stroke={lines[i].color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          ))}
          {drawLevel && (
            <text className="chart-level" x={left + plotW} y={y(drawLevel.value) < TOP + 16 ? y(drawLevel.value) + 15 : y(drawLevel.value) - 6} textAnchor="end">{drawLevel.label}</text>
          )}
          {[...view.buys.keys()].map(i => lines[0].values[i] !== null && (
            <circle key={i} cx={x(i)} cy={y(lines[0].values[i]!)} r={5} fill={VIZ.ink} stroke={VIZ.surface} strokeWidth={2} />
          ))}
          {lines.map(l => l.values[n - 1] !== null && (
            <circle key={l.name} cx={x(n - 1)} cy={y(l.values[n - 1]!)} r={4} fill={l.color} stroke={VIZ.surface} strokeWidth={2} />
          ))}
          {at !== null && (
            <g pointerEvents="none">
              <line x1={x(at)} x2={x(at)} y1={TOP} y2={TOP + plotH} stroke={VIZ.axis} />
              {lines.map(l => l.values[at] !== null && <circle key={l.name} cx={x(at)} cy={y(l.values[at]!)} r={4} fill={l.color} stroke={VIZ.surface} strokeWidth={2} />)}
            </g>
          )}
          <rect className="chart-plot" x={left} y={TOP} width={plotW} height={plotH} fill="transparent" tabIndex={0}
            aria-label={`${label}. Use the left and right arrow keys to read it.`}
            onPointerMove={onMove} onPointerDown={onMove} onPointerLeave={() => setHover(null)} onKeyDown={onKey} onBlur={() => setHover(null)} />
        </svg>
      )}
      {at !== null && width > 0 && (
        <ChartTip x={x(at)} width={width} title={dateText(data, t[at], at === n - 1)} note={view.buys.get(at)}
          rows={lines.map(l => ({ name: l.name, color: lines.length > 1 ? l.color : undefined, value: l.values[at] === null ? '—' : view.full(l.values[at]!) }))} />
      )}
    </div>
  )
}

/** The same numbers as rows, newest first. */
function PriceTable({ view, data, label }: { view: View; data: ChartData; label: string }) {
  const n = view.t.length
  const every = Math.ceil(n / 260)
  const rows = view.t.map((_, i) => i).filter(i => (n - 1 - i) % every === 0).reverse()
  return (
    <div className="ui-table-wrap chart-table" tabIndex={0} role="region" aria-label={label}>
      <table className="ui-table">
        <thead><tr><th>{data.intraday ? 'Time' : 'Date'}</th>{view.lines.map(l => <th key={l.name} className="num">{l.name}</th>)}</tr></thead>
        <tbody>
          {rows.map(i => (
            <tr key={i}>
              <td>{dateText(data, view.t[i], i === n - 1)}{view.buys.has(i) && <span className="cell-sub">{view.buys.get(i)}</span>}</td>
              {view.lines.map(l => <td key={l.name} className="num">{l.values[i] === null ? '—' : view.full(l.values[i]!)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/* ---------- The chart with its controls ---------- */

export function PriceChart({ item, quote, held = null, logo, actions, opens = '1d', initial = null, benchmarks = BENCHMARKS }: {
  item: MarketItem
  quote: Quote | undefined
  /** What it can be compared with. */
  benchmarks?: { symbol: string; label: string }[]
  /** For a stock FIG owns. */
  held?: Held | null
  logo?: React.ReactNode
  actions?: React.ReactNode
  /** The range it opens on. */
  opens?: RangeId
  /** That range's prices, when the server already has them. */
  initial?: ChartData | null
}) {
  const [picked, setPicked] = useState<RangeId>(opens)
  const [versus, setVersus] = useState('')
  const [table, setTable] = useState(false)

  const ranges = held?.since ? [...RANGES.filter(r => r.id !== 'max'), HELD] : RANGES
  const range = ranges.find(r => r.id === picked) ?? RANGES.find(r => r.id === '1y')!
  const from = range.id === 'held' ? held!.since : null
  // A yield is already a percentage, so its line can't share an axis with a price's.
  const benchmark = item.unit !== 'yield' && versus !== item.symbol ? benchmarks.find(b => b.symbol === versus) ?? null : null

  const main = useHistory(item.symbol, range.id, from, initial)
  const other = useHistory(benchmark?.symbol ?? null, range.id, from)
  const quotes = useLiveQuotes([benchmark?.symbol])
  const data = useMemo(() => (main.data ? withLive(main.data, quote) : null), [main.data, quote])
  const theirs = useMemo(() => (benchmark && other.data ? withLive(other.data, quotes[benchmark.symbol]) : null), [benchmark, other.data, quotes])
  const view = useMemo(() => {
    if (!data) return null
    if (benchmark && theirs && theirs.range === data.range) {
      if (data.range === 'held' && held?.buys.length) return moneyView(item, data, theirs, benchmark.label, held)
      return changeView(item, data, theirs, benchmark.label) ?? priceView(item, data, held)
    }
    return priceView(item, data, held)
  }, [item, data, theirs, benchmark, held])

  const price = quote?.price ?? data?.p[data.p.length - 1] ?? null
  const start = range.id === '1d' ? quote?.previousClose ?? data?.before ?? null
    : range.id === 'held' && held?.average ? held.average
    : data?.range === range.id ? data.p[0] : null
  const change = showChange(start, price, item.unit)
  const label = `${item.label}, ${range.id === 'held' ? 'since FIG bought it' : range.over}`
  const last = view ? view.t.length - 1 : 0

  return (
    <div className="price-chart">
      <div className="price-head">
        {logo}
        <div className="price-name">
          <h3>{item.label}</h3>
          {item.note && <p>{item.note}</p>}
        </div>
        {actions && <div className="price-actions">{actions}</div>}
      </div>
      <p className="price-now">
        <strong><Tick value={price}>{showPrice(price, item.unit)}</Tick></strong>
        {change && <span><b className={change.value > 0 ? 'ui-up' : change.value < 0 ? 'ui-down' : 'ui-muted'}>{change.text}</b> {range.over}</span>}
      </p>

      <div className="chart-controls">
        <div className="ui-segmented price-ranges" role="group" aria-label="How far back">
          {ranges.map(r => (
            <button key={r.id} type="button" className={r.id === range.id ? 'on' : ''} aria-pressed={r.id === range.id} onClick={() => setPicked(r.id)}>{r.label}</button>
          ))}
        </div>
        <div className="price-tools">
          {item.unit !== 'yield' && (
            <select className="ui-select ui-select-sm" aria-label="Compare with" value={benchmark ? versus : ''} onChange={e => setVersus(e.target.value)}>
              <option value="">Compare with…</option>
              {benchmarks.filter(b => b.symbol !== item.symbol).map(b => <option key={b.symbol} value={b.symbol}>{b.label}</option>)}
            </select>
          )}
          <button type="button" className="ui-btn ui-btn-ghost ui-btn-sm" aria-pressed={table} onClick={() => setTable(v => !v)}><Table2 size={15} /> {table ? 'Chart' : 'Table'}</button>
        </div>
      </div>

      {main.failed ? (
        <div className="chart-message">
          <p>This chart didn’t load.</p>
          <button type="button" className="ui-btn ui-btn-secondary ui-btn-sm" onClick={main.retry}>Try again</button>
        </div>
      ) : !view || !data ? (
        <div className="ui-skeleton chart-loading" />
      ) : (
        <div className={main.loading || other.loading ? 'chart-busy' : undefined} aria-busy={main.loading || other.loading}>
          {view.lines.length > 1 && <ChartLegend items={view.lines.map(l => ({ ...l, value: l.values[last] === null ? '—' : view.full(l.values[last]!) }))} />}
          {table ? <PriceTable view={view} data={data} label={label} /> : <Plot view={view} data={data} label={label} />}
        </div>
      )}
      {benchmark && other.failed && <p className="ui-hint">{benchmark.label} didn’t load. <button type="button" className="ui-link" onClick={other.retry}>Try again</button></p>}
    </div>
  )
}
