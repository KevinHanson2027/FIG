'use client'
// Portfolio → Allocation: the fund by sector in dollars (bars) and as weights
// (pie), and those weights against the Dow Jones. FIG's side follows the live
// prices, so these go inside <LivePortfolio>; the Dow's weights come from the
// server (lib/dow.ts) when the page loads. A sector has the same color in both
// charts, and pointing at it in one also picks it out in the other.
import { useState } from 'react'
import { money } from '@/lib/format'
import { allocation, compareWithDow, type DowStock, type Slice } from '@/lib/allocation'
import { OVERWEIGHT_COLOR, UNDERWEIGHT_COLOR, VIZ } from '@/lib/viz'
import { usePortfolio } from './LivePortfolio'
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
        <Card title="Allocation" description={`Dollars in each sector. ${money(portfolio.total)} in all.`}>
          <Bars {...shared} />
        </Card>
        <Card title="Weighting" description="Each sector’s share of the fund.">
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

/** FIG's weights against the Dow's: over or underweight, and by how much. */
export function DowComparison({ dow, sectors }: { dow: DowStock[] | null; sectors: string[] }) {
  const portfolio = usePortfolio()
  if (!portfolio.hasValues) return null
  if (!dow) {
    return (
      <Card title="Compared with the Dow Jones">
        <EmptyState title="The Dow’s prices didn’t load">Reload the page in a minute to try again.</EmptyState>
      </Card>
    )
  }

  const rows = compareWithDow(allocation(portfolio, sectors), dow)
  const max = Math.max(...rows.map(r => Math.abs(r.diff)), 1)
  const over = rows[0], under = rows[rows.length - 1]
  const summary = [
    over.stance === 'Overweight' && `most overweight in ${over.sector}, ${over.diff.toFixed(1)} points above the Dow`,
    under.stance === 'Underweight' && `most underweight in ${under.sector}, ${Math.abs(under.diff).toFixed(1)} points below it`,
  ].filter(Boolean).join(', and ')

  return (
    <Card title="Compared with the Dow Jones" description={summary ? `FIG is ${summary}.` : 'FIG’s weights are in line with the Dow’s.'} tight>
      <div className="ui-table-wrap">
        <table className="ui-table alloc-dow">
          <caption className="ui-sr-only">FIG’s weight in each sector, the Dow Jones’s weight, and the difference in percentage points</caption>
          <thead>
            <tr>
              <th>Sector<span className="cell-sub show-sm">FIG vs. Dow</span></th>
              <th className="num hide-sm">FIG</th>
              <th className="num hide-sm">Dow Jones</th>
              <th className="alloc-diff" aria-hidden><span>Underweight</span><span>Overweight</span></th>
              <th className="num">Difference</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(r => (
              <tr key={r.sector}>
                <th scope="row">
                  {r.sector}
                  <span className="cell-sub show-sm">{r.fig.toFixed(1)}% vs. {r.dow.toFixed(1)}%</span>
                </th>
                <td className="num hide-sm">{r.fig.toFixed(1)}%</td>
                <td className="num hide-sm">{r.dow.toFixed(1)}%</td>
                <td className="alloc-diff" aria-hidden>
                  {r.diff !== 0 && (
                    <span className={r.diff > 0 ? 'over' : 'under'} style={{ width: `${(Math.abs(r.diff) / max) * 50}%`, background: r.diff > 0 ? OVERWEIGHT_COLOR : UNDERWEIGHT_COLOR }} />
                  )}
                </td>
                <td className="num">
                  <strong>{points(r.diff)} pts</strong>
                  <span className="cell-sub">{r.stance}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="alloc-foot">
        <p>
          The Dow is 30 large companies, and a higher share price means a bigger weight. It holds no bonds, real estate, funds or cash,
          so FIG is overweight in anything it has there.
        </p>
        <details>
          <summary>Which sector each Dow company counts under</summary>
          <dl>
            {[...rows].filter(r => r.dow > 0).sort((a, b) => b.dow - a.dow).map(r => (
              <div key={r.sector}>
                <dt>{r.sector} <span>{r.dow.toFixed(1)}%</span></dt>
                <dd>{dow.filter(s => s.sector === r.sector).map(s => `${s.name} ${percent(s.weight)}`).join(', ')}</dd>
              </div>
            ))}
          </dl>
        </details>
      </div>
    </Card>
  )
}
