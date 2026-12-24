'use client'
// Portfolio → Overview: how the fund and the S&P 500 have moved over a range.
// One point a day is saved each weekday evening; the last point is live.
import { useMemo, useState } from 'react'
import { ChartLine } from 'lucide-react'
import { day, dayET, money, pct, todayET } from '@/lib/format'
import { monthsBefore } from '@/lib/periods'
import type { Quote } from '@/lib/types'
import { VIZ } from '@/lib/viz'
import { LineChart } from './charts'
import { usePortfolio } from './LivePortfolio'
import { useLiveQuotes } from './live-quotes'
import { Card, EmptyState } from './ui'

/** The fund's value and SPY on one day. */
export type DayValue = { date: string; fund: number; spy: number | null }

const RANGES: { id: string; months: number }[] = [
  { id: '1M', months: 1 }, { id: '3M', months: 3 }, { id: '6M', months: 6 }, { id: 'YTD', months: 0 }, { id: '1Y', months: 12 }, { id: '3Y', months: 36 }, { id: '5Y', months: 60 },
]
const SPY = ['SPY']

/** Each value as a change from the first one. */
function since(values: (number | null)[]) {
  const first = values.find(v => v !== null && v > 0)
  return values.map(v => (v !== null && first ? v / first - 1 : null))
}

export function PerformanceCard({ history, quotes: initial, dividends }: {
  history: DayValue[]
  quotes: Record<string, Quote>
  /** The S&P 500 numbers include its dividends. */
  dividends: boolean
}) {
  const portfolio = usePortfolio()
  const spy = useLiveQuotes(SPY, initial).SPY?.price ?? null
  const [range, setRange] = useState('')
  const today = todayET()

  // The latest prices are the newest point, in place of that evening's saved one.
  const now = portfolio.hasValues && portfolio.quotedAt ? dayET(portfolio.quotedAt) : null
  const days = useMemo(() => {
    if (!now || (history.length > 0 && history[history.length - 1].date > now)) return history
    return [...history.filter(d => d.date !== now), { date: now, fund: portfolio.total, spy }]
  }, [history, now, portfolio.total, spy])

  const ranges = RANGES
    .map(r => ({ id: r.id, start: r.months ? monthsBefore(today, r.months) : `${Number(today.slice(0, 4)) - 1}-12-31` }))
    .filter(r => days.length > 0 && days[0].date < r.start)
  const start = ranges.find(r => r.id === range)?.start
  // From the last value on or before the first day.
  const shown = start ? days.slice(Math.max(0, days.findIndex(d => d.date > start) - 1)) : days
  const fund = since(shown.map(d => d.fund))
  const index = since(shown.map(d => d.spy))
  const small = Math.max(...[...fund, ...index].map(v => Math.abs(v ?? 0))) < 0.02
  // "+4.2%", and "+5%" for the round numbers beside the gridlines.
  const percent = (v: number) => pct(v, Math.abs(v * 100 - Math.round(v * 100)) < 1e-6 ? 0 : small ? 2 : 1).replace('-', '−')

  return (
    <Card title="Performance" description={shown.length >= 2 ? `${money(shown[0].fund)} on ${day(shown[0].date)}, ${money(shown[shown.length - 1].fund)} now.` : undefined}>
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
          <p className="ui-hint" style={{ marginTop: 8 }}>{dividends && 'Both lines include dividends. '}A new value is saved every weekday evening. Money added to or taken out of the fund shows up as a move.</p>
        </>
      ) : (
        <EmptyState icon={<ChartLine size={20} />} title="Performance history is building">
          FIG&apos;s total value is saved every weekday evening{portfolio.hasValues ? '' : ' once share counts are entered'}. The chart starts after the first one.
        </EmptyState>
      )}
    </Card>
  )
}
