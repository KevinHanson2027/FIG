// The time ranges of a price chart (components/portal/PriceChart), shared by
// the browser and /api/history.
import { monthsBefore, periodStarts } from '@/lib/periods'

export type RangeId = '1d' | '1w' | '1m' | '6m' | 'ytd' | '1y' | '5y' | 'max' | 'held'

/** `over` finishes "+1.2% …". */
export const RANGES: { id: RangeId; label: string; over: string }[] = [
  { id: '1d', label: '1D', over: 'today' },
  { id: '1w', label: '1W', over: 'past week' },
  { id: '1m', label: '1M', over: 'past month' },
  { id: '6m', label: '6M', over: 'past 6 months' },
  { id: 'ytd', label: 'YTD', over: 'this year' },
  { id: '1y', label: '1Y', over: 'past year' },
  { id: '5y', label: '5Y', over: 'past 5 years' },
  { id: 'max', label: 'Max', over: 'all time' },
]
/** For FIG's own holdings, in place of Max. */
export const HELD: { id: RangeId; label: string; over: string } = { id: 'held', label: 'Since bought', over: 'since FIG bought it' }

export const isRange = (v: string | null): v is RangeId => v === 'held' || RANGES.some(r => r.id === v)

export type ChartData = {
  symbol: string
  range: RangeId
  /** Seconds since 1970. When `intraday` is false each one is midnight UTC of the day it stands for. */
  t: number[]
  p: number[]
  intraday: boolean
  /** The exchange's clock, in seconds from UTC. */
  offset: number
  /** What one point covers. Weeks and months are dated by their first day. */
  step: 'minutes' | 'day' | 'week' | 'month'
  /** The previous day's close (1D only). */
  before: number | null
  /** How long the trading day is, in seconds (1D only), so a morning chart leaves room for the afternoon. */
  session: number | null
}

/** The first day of a range that isn't counted in minutes. A return runs from
 *  the last close on or before it, as on the heatmap. */
export function rangeStart(range: RangeId, today: string, from: string | null): string | null {
  const starts = periodStarts(today)
  if (range === '1m') return starts['1M']
  if (range === '6m') return starts['6M']
  if (range === 'ytd') return starts.YTD
  if (range === '1y') return monthsBefore(today, 12)
  if (range === '5y') return monthsBefore(today, 60)
  if (range === 'max') return '1970-01-02'
  return range === 'held' ? from : null
}

/** For each time in `t`, the last value at or before it. Lines up two charts whose points differ. */
export function valuesAt(t: number[], other: { t: number[]; p: number[] }): (number | null)[] {
  let j = -1
  return t.map(at => {
    while (j + 1 < other.t.length && other.t[j + 1] <= at) j++
    return j >= 0 ? other.p[j] : null
  })
}
