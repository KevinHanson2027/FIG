// Look-back windows for the Portfolio heatmap (1W … 3Y): where each one starts.
// Shared by the server (which finds each holding's close on that day) and the
// browser (which divides the live price by it).

/** `over` finishes "the return …". */
export const PERIODS = [
  { id: '1W', label: '1W', over: 'over the past week' },
  { id: '1M', label: '1M', over: 'over the past month' },
  { id: '3M', label: '3M', over: 'over the past 3 months' },
  { id: '6M', label: '6M', over: 'over the past 6 months' },
  { id: 'YTD', label: 'YTD', over: 'so far this year' },
  { id: '3Y', label: '3Y', over: 'over the past 3 years' },
] as const

export type PeriodId = (typeof PERIODS)[number]['id']

export const isPeriod = (v: string): v is PeriodId => PERIODS.some(p => p.id === v)

const iso = (d: Date) => d.toISOString().slice(0, 10)

/** The same day `n` months earlier, clamped to the month's end ("2026-05-31", 3 → "2026-02-28"). */
export function monthsBefore(day: string, n: number) {
  const [y, m, d] = day.split('-').map(Number)
  const index = y * 12 + (m - 1) - n
  const year = Math.floor(index / 12), month = index % 12
  const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
  return iso(new Date(Date.UTC(year, month, Math.min(d, last))))
}

/** The day each window starts. A return runs from the last close on or before it. */
export function periodStarts(today: string): Record<PeriodId, string> {
  return {
    '1W': iso(new Date(Date.parse(`${today}T00:00:00Z`) - 7 * 86_400_000)),
    '1M': monthsBefore(today, 1),
    '3M': monthsBefore(today, 3),
    '6M': monthsBefore(today, 6),
    YTD: `${Number(today.slice(0, 4)) - 1}-12-31`,
    '3Y': monthsBefore(today, 36),
  }
}

/** Closing prices on each window's start day, by symbol (null: no price that far back). */
export type PeriodBases = {
  today: string
  starts: Record<PeriodId, string>
  closes: Record<string, Partial<Record<PeriodId, number | null>>>
}
