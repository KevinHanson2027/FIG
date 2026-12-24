'use client'
// Small, dependency-free charts that follow the portal's data-viz rules:
// thin marks, hairline grid, one axis, legend for 2+ series, direct end
// labels, crosshair tooltip that lists every series, and a table view.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Table2 } from 'lucide-react'
import { VIZ } from '@/lib/viz'

// Diverging ramp (−1 → +1): blue ← gray → red, computed in OKLab from the
// documented poles; every step clears 4.5:1 for dark-ink labels.
export const DIVERGING = ['#2a78d6', '#6097de', '#90b5e4', '#c0d2e9', '#f0efec', '#f3c9c2', '#f1a299', '#ec7971', '#e34948']

export function divergingColor(v: number) {
  const clamped = Math.max(-1, Math.min(1, v))
  return DIVERGING[Math.round((clamped + 1) * 4)]
}

/** A round distance between gridlines: 1, 2 or 5 times a power of ten. */
export function niceStep(range: number, target = 4) {
  const raw = range / target
  const mag = 10 ** Math.floor(Math.log10(raw))
  const norm = raw / mag
  return (norm < 1.5 ? 1 : norm < 3 ? 2 : norm < 7 ? 5 : 10) * mag
}

/** The size of an element, kept up to date. 0 × 0 until it's on screen. */
export function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  useEffect(() => {
    if (!ref.current) return
    const ro = new ResizeObserver(([e]) => setSize({ width: Math.floor(e.contentRect.width), height: Math.floor(e.contentRect.height) }))
    ro.observe(ref.current)
    return () => ro.disconnect()
  }, [])
  return [ref, size] as const
}

/** The names of the lines in a chart, with a short sample of each. */
export function ChartLegend({ items }: { items: { name: string; color: string; value?: React.ReactNode }[] }) {
  return (
    <div className="chart-legend" aria-label="Legend">
      {items.map(s => (
        <span key={s.name}><i style={{ background: s.color }} />{s.name}{s.value !== undefined && <strong>{s.value}</strong>}</span>
      ))}
    </div>
  )
}

/** The box beside the crosshair, on whichever side has room. `x` is the crosshair's place in a chart `width` wide. */
export function ChartTip({ x, width, title, rows, note }: {
  x: number
  width: number
  title: string
  rows: { name: string; color?: string; value: React.ReactNode }[]
  note?: React.ReactNode
}) {
  return (
    <div className="chart-tip" role="status" style={x > width / 2 ? { right: width - x + 12 } : { left: x + 12 }}>
      <div>{title}</div>
      {rows.map(r => (
        <div key={r.name} className="chart-tip-row"><span>{r.color && <i style={{ background: r.color }} />}{r.name}</span><strong>{r.value}</strong></div>
      ))}
      {note && <div className="chart-tip-note">{note}</div>}
    </div>
  )
}

export type LineSeries = { name: string; color: string; values: (number | null)[]; emphasis?: boolean }

const inUtc = (d: string, options: Intl.DateTimeFormatOptions) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', ...options })

/** Multi-series line chart over shared dates (one y-axis). */
export function LineChart({ dates, series, height = 260, format = (v: number) => v.toFixed(1), label, every = 'day', controls }: {
  dates: string[]
  series: LineSeries[]
  height?: number
  format?: (v: number) => string
  label: string
  /** What each date stands for: that day, or the month or quarter it starts. */
  every?: 'day' | 'month' | 'quarter'
  /** Buttons for the row above the chart, such as how far back it goes. */
  controls?: React.ReactNode
}) {
  const [box, { width }] = useSize<HTMLDivElement>()
  const [hover, setHover] = useState<number | null>(null)
  const [showTable, setShowTable] = useState(false)
  const { min, max, ticks } = useMemo(() => {
    const all = series.flatMap(s => s.values).filter((v): v is number => v !== null && Number.isFinite(v))
    if (!all.length) return { min: 0, max: 1, ticks: [0, 1] }
    let lo = Math.min(...all), hi = Math.max(...all)
    if (lo === hi) { lo -= 1; hi += 1 }
    const step = niceStep(hi - lo)
    const start = Math.floor(lo / step) * step, end = Math.ceil(hi / step) * step
    const t: number[] = []
    for (let v = start; v <= end + step / 2; v += step) t.push(Number(v.toFixed(10)))
    return { min: start, max: end, ticks: t }
  }, [series])
  const compared = series.length > 1
  const pad = { top: 12, right: compared ? 16 : 76, bottom: 28, left: Math.max(44, 14 + 7 * Math.max(...ticks.map(t => format(t).length))) }
  const plotW = Math.max(0, width - pad.left - pad.right)
  const plotH = height - pad.top - pad.bottom

  const x = (i: number) => pad.left + (dates.length <= 1 ? plotW / 2 : (i / (dates.length - 1)) * plotW)
  const y = (v: number) => pad.top + plotH - ((v - min) / (max - min)) * plotH

  const xTicks = useMemo(() => {
    if (dates.length < 2) return dates.map((_, i) => i)
    const n = Math.min(5, dates.length, Math.max(2, Math.floor(plotW / 76)))
    return Array.from({ length: n }, (_, k) => Math.round((k / (n - 1)) * (dates.length - 1)))
  }, [dates, plotW])

  const years = dates.length > 1 && Date.parse(dates[dates.length - 1]) - Date.parse(dates[0]) > 400 * 86_400_000
  const fmtDate = (d: string, long = false) =>
    every === 'quarter' ? `Q${Math.floor((Number(d.slice(5, 7)) + 2) / 3)} ${d.slice(0, 4)}`
      : every === 'month' || (years && !long) ? inUtc(d, { month: 'short', year: 'numeric' })
      : inUtc(d, { month: 'short', day: 'numeric', ...(long ? { year: 'numeric' } : {}) })

  function path(values: (number | null)[]) {
    let d = ''
    values.forEach((v, i) => {
      if (v === null || !Number.isFinite(v)) return
      d += `${d && values[i - 1] !== null ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`
    })
    return d
  }

  function onMove(e: React.PointerEvent<SVGRectElement>) {
    const rect = e.currentTarget.getBoundingClientRect()
    const rel = (e.clientX - rect.left) / rect.width
    setHover(Math.max(0, Math.min(dates.length - 1, Math.round(rel * (dates.length - 1)))))
  }

  function onKey(e: React.KeyboardEvent) {
    if (e.key === 'ArrowRight') setHover(h => Math.min(dates.length - 1, (h ?? -1) + 1))
    else if (e.key === 'ArrowLeft') setHover(h => Math.max(0, (h ?? dates.length) - 1))
    else if (e.key === 'Escape') setHover(null)
  }

  const lastIndex = (vals: (number | null)[]) => { for (let i = vals.length - 1; i >= 0; i--) if (vals[i] !== null) return i; return -1 }
  // Drawn back to front, with the line that matters most on top.
  const ordered = [...series].sort((a, b) => Number(Boolean(a.emphasis)) - Number(Boolean(b.emphasis)))
  // The latest value: beside the end of a single line, in the legend when there are more.
  const legend = <ChartLegend items={series.map(s => { const i = lastIndex(s.values); return { name: s.name, color: s.color, value: i < 0 ? undefined : format(s.values[i]!) } })} />

  return (
    <figure style={{ margin: 0 }}>
      <div className="chart-controls">
        {controls ?? (compared ? legend : <span />)}
        <button type="button" className="ui-btn ui-btn-ghost ui-btn-sm" onClick={() => setShowTable(t => !t)} aria-pressed={showTable}>
          <Table2 size={15} /> {showTable ? 'Chart' : 'Table'}
        </button>
      </div>
      {controls && compared && legend}

      {showTable ? (
        <div className="ui-table-wrap" style={{ maxHeight: height, overflowY: 'auto' }}>
          <table className="ui-table">
            <caption className="ui-sr-only">{label}</caption>
            <thead><tr><th>Date</th>{series.map(s => <th key={s.name} className="num">{s.name}</th>)}</tr></thead>
            <tbody>
              {dates.map((d, i) => ({ d, i })).filter(({ i }) => i % Math.max(1, Math.ceil(dates.length / 60)) === 0 || i === dates.length - 1).reverse().map(({ d, i }) => (
                <tr key={d}><td>{fmtDate(d, true)}</td>{series.map(s => <td key={s.name} className="num">{s.values[i] === null ? '—' : format(s.values[i]!)}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div ref={box} className="chart-box" style={{ height }}>
          {width > 0 && (
            <svg width={width} height={height} role="img" aria-label={label}>
              {ticks.map(t => (
                <g key={t}>
                  <line x1={pad.left} x2={pad.left + plotW} y1={y(t)} y2={y(t)} stroke={VIZ.grid} strokeWidth={1} shapeRendering="crispEdges" />
                  <text x={pad.left - 8} y={y(t)} dy="0.32em" textAnchor="end">{format(t)}</text>
                </g>
              ))}
              <line x1={pad.left} x2={pad.left + plotW} y1={pad.top + plotH} y2={pad.top + plotH} stroke={VIZ.axis} strokeWidth={1} shapeRendering="crispEdges" />
              {xTicks.map((i, k) => (
                <text key={i} x={x(i)} y={height - 8}
                  textAnchor={k === 0 ? 'start' : k === xTicks.length - 1 ? 'end' : 'middle'}>{fmtDate(dates[i])}</text>
              ))}
              {ordered.map(s => (
                <path key={s.name} d={path(s.values)} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
              ))}
              {ordered.map(s => {
                const i = lastIndex(s.values)
                if (i < 0) return null
                const end = { x: x(i), y: y(s.values[i]!) }
                return (
                  <g key={s.name}>
                    <circle cx={end.x} cy={end.y} r={4} fill={s.color} stroke={VIZ.surface} strokeWidth={2} />
                    {!compared && (
                      <text x={end.x + 8} y={end.y} dy="0.32em" style={{ fontSize: 12, fontWeight: 600, fill: VIZ.ink }}>{format(s.values[i]!)}</text>
                    )}
                  </g>
                )
              })}
              {hover !== null && hover < dates.length && (
                <g pointerEvents="none">
                  <line x1={x(hover)} x2={x(hover)} y1={pad.top} y2={pad.top + plotH} stroke={VIZ.axis} strokeWidth={1} />
                  {ordered.map(s => s.values[hover] !== null && (
                    <circle key={s.name} cx={x(hover)} cy={y(s.values[hover]!)} r={4} fill={s.color} stroke={VIZ.surface} strokeWidth={2} />
                  ))}
                </g>
              )}
              <rect
                x={pad.left} y={pad.top} width={plotW} height={plotH} fill="transparent"
                tabIndex={0} aria-label={`${label}. Use left and right arrow keys to read values.`}
                onPointerMove={onMove} onPointerLeave={() => setHover(null)} onKeyDown={onKey} onBlur={() => setHover(null)}
                className="chart-plot"
              />
            </svg>
          )}
          {hover !== null && hover < dates.length && width > 0 && (
            <ChartTip x={x(hover)} width={width} title={fmtDate(dates[hover], true)}
              rows={series.map(s => ({ name: s.name, color: s.color, value: s.values[hover] === null ? '—' : format(s.values[hover]!) }))} />
          )}
        </div>
      )}
    </figure>
  )
}

/** Horizontal bars for one series (e.g. allocation): one hue, value at the tip.
 *  `unit` is a plain string (not a format function) so Server Components can pass it. */
export function BarList({ items, unit = 'number', max: maxOverride }: {
  items: { label: string; value: number; note?: string }[]
  unit?: 'percent' | 'number'
  max?: number
}) {
  const format = (v: number) => (unit === 'percent' ? `${v.toFixed(1)}%` : v.toLocaleString('en-US'))
  const max = maxOverride ?? Math.max(...items.map(i => i.value), 0)
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(90px, max-content) minmax(0, 1fr)', gap: '10px 14px', alignItems: 'center' }}>
      {items.map(i => (
        <div key={i.label} style={{ display: 'contents' }} title={`${i.label}: ${format(i.value)}${i.note ? ` (${i.note})` : ''}`}>
          <span style={{ fontSize: '0.8125rem', color: 'var(--ui-text)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{i.label}</span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
            <span style={{
              height: 12, width: `${max > 0 ? Math.max(1.5, (i.value / max) * 100) : 0}%`, maxWidth: 'calc(100% - 64px)',
              background: VIZ.series, borderRadius: '0 4px 4px 0', flexShrink: 0,
            }} />
            <span style={{ fontSize: '0.8125rem', fontWeight: 600, color: 'var(--ui-ink)', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{format(i.value)}</span>
          </span>
        </div>
      ))}
    </div>
  )
}

/** Correlation-style matrix with a diverging color scale and values in each cell. */
export function Heatmap({ labels, matrix, caption }: { labels: string[]; matrix: number[][]; caption: string }) {
  const n = labels.length
  return (
    <div>
      <div className="ui-table-wrap">
        <table style={{ borderCollapse: 'separate', borderSpacing: 2, fontSize: '0.72rem', margin: '0 auto' }}>
          <caption className="ui-sr-only">{caption}</caption>
          <thead>
            <tr>
              <th />
              {labels.map(l => <th key={l} scope="col" style={{ fontWeight: 600, color: 'var(--ui-muted)', padding: '0 2px 4px', writingMode: n > 10 ? 'vertical-rl' : undefined }}>{l}</th>)}
            </tr>
          </thead>
          <tbody>
            {labels.map((row, i) => (
              <tr key={row}>
                <th scope="row" style={{ fontWeight: 600, color: 'var(--ui-muted)', textAlign: 'right', paddingRight: 6 }}>{row}</th>
                {labels.map((col, j) => {
                  const v = matrix[i][j]
                  return (
                    <td key={col} title={`${row} vs ${col}: ${v.toFixed(2)}`}
                      style={{ width: 38, height: 32, minWidth: 38, textAlign: 'center', background: divergingColor(v), color: VIZ.ink, borderRadius: 4, fontVariantNumeric: 'tabular-nums' }}>
                      {i === j ? '' : v.toFixed(2)}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="ui-row" style={{ justifyContent: 'center', gap: 8, marginTop: 12, fontSize: '0.75rem', color: 'var(--ui-muted)' }} aria-hidden>
        <span>−1 move opposite</span>
        <span style={{ display: 'flex' }}>{DIVERGING.map(c => <span key={c} style={{ width: 18, height: 10, background: c }} />)}</span>
        <span>+1 move together</span>
      </div>
    </div>
  )
}
