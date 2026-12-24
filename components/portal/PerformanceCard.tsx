'use client'
// Portfolio → Overview: how the fund and the S&P 500 have moved over a range.
// Finished months match Fidelity's returns (lib/track-record.ts); the last point is live.
import { useMemo, useState } from 'react'
import { ChartLine } from 'lucide-react'
import { day, dayET, money, pct, todayET } from '@/lib/format'
import { monthsBefore } from '@/lib/periods'
import type { officialReturns, TrackPoint } from '@/lib/track-record'
import type { Quote } from '@/lib/types'
import { VIZ } from '@/lib/viz'
import { LineChart } from './charts'
import { usePortfolio } from './LivePortfolio'
import { useLiveQuotes } from './live-quotes'
import { Card, EmptyState } from './ui'
import { Signed } from './SnapshotCard'

const RANGES: { id: string; months: number }[] = [
  { id: '1M', months: 1 }, { id: '3M', months: 3 }, { id: '6M', months: 6 }, { id: 'YTD', months: 0 }, { id: '1Y', months: 12 }, { id: '3Y', months: 36 }, { id: '5Y', months: 60 }, { id: '10Y', months: 120 },
]
const SPY = ['SPY']

/** Each value as a change from the first one. */
function since(values: (number | null)[]) {
  const first = values.find(v => v !== null && v > 0)
  return values.map(v => (v !== null && first ? v / first - 1 : null))
}

export function PerformanceCard({ history, quotes: initial, dividends, official }: {
  history: TrackPoint[]
  quotes: Record<string, Quote>
  /** The S&P 500 numbers include its dividends. */
  dividends: boolean
  official: ReturnType<typeof officialReturns>
}) {
  const portfolio = usePortfolio()
  const spy = useLiveQuotes(SPY, initial).SPY?.price ?? null
  const [range, setRange] = useState('')
  const today = todayET()

  // The latest prices are the newest point, in place of that evening's saved one.
  const now = portfolio.hasValues && portfolio.quotedAt ? dayET(portfolio.quotedAt) : null
  const days = useMemo(() => {
    if (!now || (history.length > 0 && history[history.length - 1].date > now)) return history
    return [...history.filter(d => d.date !== now), { date: now, fund: portfolio.total, spy, daily: true }]
  }, [history, now, portfolio.total, spy])

  const ranges = RANGES
    .map(r => ({ id: r.id, start: r.months ? monthsBefore(today, r.months) : `${Number(today.slice(0, 4)) - 1}-12-31` }))
    .filter(r => days.length > 0 && days[0].date < r.start)
  const start = ranges.find(r => r.id === range)?.start
  const shown = useMemo(() => {
    // From the last value on or before the first day, or the nearest month's end where there are no daily values.
    let from = start ? Math.max(0, days.findIndex(d => d.date > start) - 1) : 0
    if (start && !days[from].daily && Date.parse(days[from + 1].date) - Date.parse(start) < Date.parse(start) - Date.parse(days[from].date)) from++
    const some = days.slice(from)
    // Once a view reaches back past the daily values it shows every month's end, so the points stay evenly spaced.
    return some.some(d => !d.daily) ? some.filter((d, i) => i === 0 || i === some.length - 1 || d.date.slice(0, 7) !== some[i + 1].date.slice(0, 7)) : some
  }, [days, start])
  const fund = since(shown.map(d => d.fund))
  const index = since(shown.map(d => d.spy))
  const small = Math.max(...[...fund, ...index].map(v => Math.abs(v ?? 0))) < 0.02
  // "+4.2%", and "+5%" for the round numbers beside the gridlines.
  const percent = (v: number) => pct(v, Math.abs(v * 100 - Math.round(v * 100)) < 1e-6 ? 0 : small ? 2 : 1).replace('-', '−')

  return (
    <Card title="Performance" description={shown.length >= 2 ? `Since ${day(shown[0].date)}. The fund is worth ${money(shown[shown.length - 1].fund)} now.` : undefined}>
      {days.length >= 2 ? (
        <>
          <LineChart
            label="Change in FIG’s portfolio value and in the S&P 500"
            dates={shown.map(d => d.date)}
            series={[
              { name: 'FIG portfolio', color: VIZ.series, emphasis: true, values: fund },
              { name: 'S&P 500 (SPY)', color: VIZ.context, values: index },
            ]}
            format={percent}
            controls={ranges.length > 0 ? (
              <div className="ui-segmented" role="group" aria-label="How far back">
                {[...ranges.map(r => r.id), 'All'].map(id => {
                  const on = id === 'All' ? !start : id === range
                  return <button key={id} type="button" className={on ? 'on' : ''} aria-pressed={on} onClick={() => setRange(id)}>{id}</button>
                })}
              </div>
            ) : undefined}
          />
          <p className="ui-hint" style={{ marginTop: 8 }}>{official
            ? `Through ${day(official.through)} these are Fidelity’s returns. After that they follow what FIG holds, at live prices.`
            : 'A new value is saved every weekday evening. Money added to or taken out of the fund shows up as a move.'}{dividends && ' Both lines include dividends.'}</p>
          {official && (
            <section className="perf-official" aria-label={`Returns through ${day(official.through)}`}>
              <h3>Returns through {day(official.through)}</h3>
              <dl>
                {official.periods.map(p => (
                  <div key={p.id}>
                    <dt>{p.id === 'All' ? `Since ${official.since.slice(0, 4)}` : p.id}</dt>
                    <dd><Signed v={p.fund} /></dd>
                    <dd>S&amp;P {p.spy === null ? '—' : pct(p.spy, 1).replace('-', '−')}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}
        </>
      ) : (
        <EmptyState icon={<ChartLine size={20} />} title="Performance history is building">
          FIG&apos;s total value is saved every weekday evening{portfolio.hasValues ? '' : ' once share counts are entered'}. The chart starts after the first one.
        </EmptyState>
      )}
    </Card>
  )
}
