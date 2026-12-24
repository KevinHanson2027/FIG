'use client'
// Portfolio → Allocation: FIG's stocks against the Dow Jones U.S. Total Market
// Index, the way Fidelity shows it, then the whole fund by FIG sector in dollars
// (bars) and as weights (pie). FIG's side follows the live prices, so these go
// inside <LivePortfolio>; the index and each holding's standard sectors come from
// the server (lib/benchmark.ts). A FIG sector has the same color in the bars and
// the pie, and pointing at it in one also picks it out in the other.
import { useState, type CSSProperties } from 'react'
import { ArrowDown, ArrowUp } from 'lucide-react'
import { money } from '@/lib/format'
import { allocation, compareWithIndex, type SectorMix, type SectorWeight, type Slice } from '@/lib/allocation'
import { VIZ } from '@/lib/viz'
import { usePortfolio } from './LivePortfolio'
import { sorted, useSort } from './sort'
import { Card, EmptyState } from './ui'

const percent = (weight: number) => `${(weight * 100).toFixed(1)}%`
const points = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(1)}`

type Hover = { name: string; chart: 'bars' | 'pie'; x: number; y: number } | null

export function AllocationCharts({ sectors }: { sectors: string[] }) {
  const portfolio = usePortfolio()
  const [hover, setHover] = useState<Hover>(null)
  const slices = allocation(portfolio, sectors)

  if (!portfolio.hasValues) {
    return (
      <Card>
        <EmptyState title="No allocation to show yet">It appears once the holdings have share counts and prices.</EmptyState>
      </Card>
    )
  }

  const shared = { slices, hover, setHover }
  return (
    <>
      <div className="ui-grid ui-grid-2 alloc-cards">
        <Card title="Allocation" description={`Dollars in each FIG sector, with bonds and cash. ${money(portfolio.total)} in all.`}>
          <Bars {...shared} />
        </Card>
        <Card title="Weighting" description="Each FIG sector’s share of the whole fund.">
          <Pie {...shared} />
        </Card>
      </div>
      {portfolio.unpriced > 0 && (
        <p className="ui-hint" style={{ marginTop: 12 }}>
          {portfolio.unpriced} holding{portfolio.unpriced === 1 ? ' has' : 's have'} no price right now and {portfolio.unpriced === 1 ? 'is' : 'are'} left out.
        </p>
      )}
    </>
  )
}

type ChartProps = { slices: Slice[]; hover: Hover; setHover: React.Dispatch<React.SetStateAction<Hover>> }

/** Where the pointer is inside the chart, for the details box. */
function at(e: React.MouseEvent) {
  const box = e.currentTarget.closest('.alloc')!.getBoundingClientRect()
  return { x: e.clientX - box.left, y: e.clientY - box.top }
}

const faded = (hover: Hover, s: Slice) => (hover && hover.name !== s.name ? ' faded' : '')

function Bars({ slices, hover, setHover }: ChartProps) {
  const max = Math.max(...slices.map(s => s.value))
  return (
    <div className="alloc" onMouseLeave={() => setHover(null)}>
      <ul className="alloc-bars" aria-label="Dollars in each sector">
        {slices.map(s => (
          <li
            key={s.name}
            tabIndex={0}
            className={`alloc-row${faded(hover, s)}`}
            onMouseMove={e => setHover({ name: s.name, chart: 'bars', ...at(e) })}
            onFocus={e => setHover({ name: s.name, chart: 'bars', x: 120, y: e.currentTarget.offsetTop + e.currentTarget.offsetHeight - 8 })}
            // A tap on something else has already picked that out by the time this row loses focus.
            onBlur={() => setHover(h => (h?.chart === 'bars' && h.name === s.name ? null : h))}
          >
            <span className="alloc-name">{s.name}</span>
            <span className="alloc-track">
              {/* The longest bar leaves room for its amount. */}
              <span className="alloc-bar" style={{ width: `calc((100% - 72px) * ${(s.value / max).toFixed(4)})`, background: s.color.fill }} />
              <span className="alloc-amount">{money(s.value)}</span>
            </span>
          </li>
        ))}
      </ul>
      {hover?.chart === 'bars' && <Details slices={slices} hover={hover} />}
    </div>
  )
}

const R = 118 // the pie's radius, in a 240 × 240 drawing
const point = (turn: number, r: number) => [120 + r * Math.sin(2 * Math.PI * turn), 120 - r * Math.cos(2 * Math.PI * turn)].map(v => v.toFixed(2)).join(',')

function Pie({ slices, hover, setHover }: ChartProps) {
  const total = slices.reduce((sum, s) => sum + s.value, 0)
  let turn = 0
  const parts = slices.map(s => {
    const start = turn
    turn += s.value / total
    return { slice: s, start, end: turn }
  })
  const show = (s: Slice) => (e: React.MouseEvent) => setHover({ name: s.name, chart: 'pie', ...at(e) })
  return (
    <div className="alloc alloc-split" onMouseLeave={() => setHover(null)}>
      <svg className="alloc-pie" viewBox="0 0 240 240" role="img" aria-label={`Pie chart of the fund by sector: ${slices.map(s => `${s.name} ${percent(s.weight)}`).join(', ')}`}>
        {parts.map(({ slice: s, start, end }) => (
          <g key={s.name} className={`alloc-slice${faded(hover, s)}`} onMouseMove={show(s)}>
            {parts.length === 1
              ? <circle cx={120} cy={120} r={R} fill={s.color.fill} />
              : <path d={`M120,120 L${point(start, R)} A${R},${R} 0 ${end - start > 0.5 ? 1 : 0} 1 ${point(end, R)} Z`} fill={s.color.fill} stroke={VIZ.surface} strokeWidth={2} strokeLinejoin="round" />}
            {/* Smaller slices have no room for a label; the list beside the pie has them all. */}
            {s.weight >= 0.08 && (
              <text x={point((start + end) / 2, R * 0.68).split(',')[0]} y={point((start + end) / 2, R * 0.68).split(',')[1]} dy="0.35em" textAnchor="middle" fill={s.color.ink}>{percent(s.weight)}</text>
            )}
          </g>
        ))}
      </svg>
      <ul className="alloc-legend" aria-label="Weight of each sector">
        {slices.map(s => (
          <li key={s.name} className={`alloc-row${faded(hover, s)}`} onMouseMove={show(s)}>
            <span className="alloc-key" style={{ background: s.color.fill }} />
            <span className="alloc-name">{s.name}</span>
            <strong>{percent(s.weight)}</strong>
          </li>
        ))}
      </ul>
      {hover?.chart === 'pie' && <Details slices={slices} hover={hover} />}
    </div>
  )
}

/** The box beside the pointer: the sector's numbers and its largest holdings. */
function Details({ slices, hover }: { slices: Slice[]; hover: NonNullable<Hover> }) {
  const s = slices.find(x => x.name === hover.name)
  if (!s) return null
  const more = s.holdings.length - 3
  return (
    <div className="heatmap-tip alloc-tip" style={{ left: `clamp(0px, ${Math.round(hover.x + 14)}px, calc(100% - 228px))`, top: Math.round(hover.y + 16) }}>
      <div className="heatmap-tip-head">
        <strong>{s.name}</strong>
        {s.holdings.length > 0 && <span>{s.holdings.length} holding{s.holdings.length === 1 ? '' : 's'}</span>}
      </div>
      <dl>
        <div><dt>Value</dt><dd>{money(s.value)}</dd></div>
        <div><dt>Weight</dt><dd>{percent(s.weight)}</dd></div>
      </dl>
      {s.holdings.length > 0 && (
        <p className="heatmap-tip-note">
          {s.holdings.slice(0, 3).map(h => `${h.label} ${percent(h.weight)}`).join(', ')}{more > 0 ? ` and ${more} more` : ''}
        </p>
      )}
    </div>
  )
}

const INDEX_NAME = 'Dow Jones U.S. Total Market Index'
const NUMBERS = { fig: 'FIG', index: 'Index', diff: 'Difference' } as const

/** FIG's stocks against the index: a column for each sector and a line where the
 *  index is, with the numbers underneath. On small screens each sector is a row. */
export function IndexComparison({ index, mixes }: { index: SectorMix; mixes: Record<string, SectorMix> }) {
  const portfolio = usePortfolio()
  const { sort, toggle } = useSort<keyof typeof NUMBERS>({ key: 'fig', asc: false })
  const [hover, setHover] = useState<{ sector: string; x: number; y: number } | null>(null)
  const { rows, total, missing } = compareWithIndex(portfolio.positions, mixes, index)
  if (!total) return null

  const tallest = Math.max(...rows.flatMap(r => [r.fig, r.index]))
  const byDiff = [...rows].sort((a, b) => b.diff - a.diff)
  const over = byDiff[0], under = byDiff[byDiff.length - 1]
  const shown = rows.find(r => r.sector === hover?.sector)

  return (
    <Card
      title={`FIG vs. the ${INDEX_NAME}`}
      description={`Most overweight in ${over.sector} (${points(over.diff)} points), most underweight in ${under.sector} (${points(under.diff)}).`}
    >
      <div className="chart-legend">
        <span><i style={{ background: VIZ.series, height: 12 }} />FIG</span>
        <span><i style={{ background: VIZ.ink }} />{INDEX_NAME}</span>
      </div>
      <div className="alloc" onMouseLeave={() => setHover(null)}>
        <ul className="alloc-cols" aria-label={`FIG’s weight in each sector, the ${INDEX_NAME}’s, and the difference in points`}>
          <li className="alloc-heads">
            {(Object.keys(NUMBERS) as (keyof typeof NUMBERS)[]).map(key => (
              <button key={key} type="button" className={`ui-sort${sort?.key === key ? ' on' : ''}`} title={`Sort by ${NUMBERS[key]}`} onClick={() => toggle(key, true)}>
                {NUMBERS[key]}{sort?.key === key && (sort.asc ? <ArrowUp size={12} aria-hidden /> : <ArrowDown size={12} aria-hidden />)}
              </button>
            ))}
          </li>
          {sorted(rows, sort, (r, key) => r[key]).map(r => (
            <li
              key={r.sector}
              tabIndex={0}
              className={`alloc-row${hover && hover.sector !== r.sector ? ' faded' : ''}`}
              onMouseMove={e => setHover({ sector: r.sector, ...at(e) })}
              onFocus={e => setHover({ sector: r.sector, x: e.currentTarget.offsetLeft, y: e.currentTarget.offsetTop + 40 })}
              onBlur={() => setHover(h => (h?.sector === r.sector ? null : h))}
            >
              <span className="alloc-plot" style={{ '--fig': r.fig / tallest, '--index': r.index / tallest } as CSSProperties} aria-hidden>
                <span style={{ background: VIZ.series }} />
                <span style={{ background: VIZ.ink }} />
              </span>
              {/* Soft hyphens let the two longest names break in a narrow column. */}
              <span className="alloc-name">{r.sector.replace('Communication', 'Communi\u00adcation').replace('Discretionary', 'Discre\u00adtionary')}</span>
              <strong>{r.fig.toFixed(1)}%</strong>
              <span className="alloc-number">{r.index.toFixed(1)}%</span>
              <span className="alloc-number">{points(r.diff)}</span>
            </li>
          ))}
        </ul>
        {hover && shown && <SectorDetails row={shown} hover={hover} />}
      </div>
      <p className="ui-hint" style={{ marginTop: 16 }}>
        Counted the way Fidelity does: stocks and funds only, no bonds or cash, and by standard sector. Amazon, Alphabet and Meta aren’t
        technology here, so these numbers differ from the FIG sectors below. The index’s weights come from a fund that follows it and can be a point away from Fidelity’s.
        {missing.length > 0 && ` Left out, because the sector didn’t load: ${missing.join(', ')}.`}
      </p>
    </Card>
  )
}

/** The box beside the pointer: weights, dollars and what's in the sector. */
function SectorDetails({ row: r, hover }: { row: SectorWeight; hover: { x: number; y: number } }) {
  const more = r.tickers.length - 6
  return (
    <div className="heatmap-tip alloc-tip" style={{ left: `clamp(0px, ${Math.round(hover.x + 14)}px, calc(100% - 228px))`, top: Math.round(hover.y + 16) }}>
      <div className="heatmap-tip-head"><strong>{r.sector}</strong></div>
      <dl>
        <div><dt>FIG</dt><dd>{r.fig.toFixed(1)}% ({money(r.value)})</dd></div>
        <div><dt>Index</dt><dd>{r.index.toFixed(1)}%</dd></div>
        <div><dt>Difference</dt><dd>{points(r.diff)} pts ({r.extra < 0 ? '−' : '+'}{money(Math.abs(r.extra))})</dd></div>
      </dl>
      {r.tickers.length > 0 && <p className="heatmap-tip-note">{r.tickers.slice(0, 6).join(', ')}{more > 0 ? ` and ${more} more` : ''}</p>}
    </div>
  )
}
