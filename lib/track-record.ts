// The fund's return history. Fidelity's own monthly returns decide where every
// finished month ends; the saved daily values shape the days between, and carry
// on alone after Fidelity's last month. Because Fidelity's returns leave out
// deposits and withdrawals, those don't count as gains or losses either.
import type { FundReturns, Snapshot } from '@/lib/types'

/** `fund` is the value scaled so that any two points give the return between them. */
export type TrackPoint = { date: string; fund: number; daily: boolean; spy: number | null }

const DAY = 86_400_000
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10)

/** "2026-11" and 1 → "2026-10". */
export function monthBack(month: string, n: number) {
  const i = Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1 - n
  return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`
}

/** A month's last weekday. */
export function monthEnd(month: string) {
  const last = Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)
  const weekday = new Date(last).getUTCDay()
  return iso(last - (weekday === 0 ? 2 : weekday === 6 ? 1 : 0) * DAY)
}

/** The unbroken run of months that ends with `last`, oldest first. */
function runTo(last: string, months: Record<string, number>) {
  const run: string[] = []
  for (let m = last; m in months; m = monthBack(m, 1)) run.unshift(m)
  return run
}

export function trackRecord(snapshots: Snapshot[], returns: FundReturns | null | undefined): TrackPoint[] {
  const saved: TrackPoint[] = snapshots
    .map(s => ({ date: s.snapshot_date, fund: Number(s.total_value), daily: true, spy: s.benchmark_close ? Number(s.benchmark_close) : null }))
    .sort((a, b) => a.date.localeCompare(b.date))
  const months = returns?.months ?? {}
  const byMonth = new Map<string, TrackPoint[]>()
  for (const p of saved) byMonth.set(p.date.slice(0, 7), [...(byMonth.get(p.date.slice(0, 7)) ?? []), p])
  // The value a month closed at, if it was saved in the month's last week.
  const close = (month: string) => {
    const p = byMonth.get(month)?.at(-1)
    return p && Date.parse(monthEnd(month)) - Date.parse(p.date) <= 7 * DAY ? p.fund : null
  }
  // Fidelity's returns and the daily values meet at the last month both have.
  const joint = Object.keys(months).sort().reverse().find(m => close(m) !== null)
  if (!joint) return saved
  const run = runTo(joint, months)
  const ends: Record<string, number> = { [joint]: close(joint)! }
  for (const m of [...run].reverse()) ends[monthBack(m, 1)] = ends[m] / (1 + months[m])

  const before = monthBack(run[0], 1)
  const points: TrackPoint[] = [{ date: monthEnd(before), fund: ends[before], daily: false, spy: null }]
  for (const m of run) {
    const from = close(monthBack(m, 1)), to = close(m)
    if (from === null || to === null) {
      points.push({ date: monthEnd(m), fund: ends[m], daily: false, spy: null })
      continue
    }
    const days = byMonth.get(m)!
    const start = ends[monthBack(m, 1)]
    // What the daily values miss that Fidelity counts, spread evenly over the month.
    const miss = (ends[m] / start) / (to / from)
    days.forEach((d, i) => points.push({ ...d, fund: start * (d.fund / from) * miss ** ((i + 1) / days.length) }))
  }
  return [...points, ...saved.filter(p => p.date.slice(0, 7) > joint)]
}

export type PeriodReturn = { id: string; fund: number; spy: number | null }

/** Fidelity's returns up to its last finished month, beside the S&P 500's over the same months. */
export function officialReturns(returns: FundReturns | null | undefined, spyOn: (day: string) => number | null): { through: string; since: string; periods: PeriodReturn[] } | null {
  const months = returns?.months ?? {}
  const last = Object.keys(months).sort().at(-1)
  if (!last) return null
  const run = runTo(last, months)
  const exact = returns?.periods && returns.periods.through.slice(0, 7) === last ? returns.periods.values : {}
  const lengths: [string, number][] = [['1M', 1], ['3M', 3], ['YTD', Number(last.slice(5, 7))], ['1Y', 12], ['3Y', 36], ['5Y', 60], ['10Y', 120], ['All', run.length]]
  const now = spyOn(monthEnd(last))
  return {
    through: monthEnd(last),
    since: monthEnd(monthBack(run[0], 1)),
    periods: lengths.filter(([, n]) => n <= run.length).map(([id, n]) => {
      const then = spyOn(monthEnd(monthBack(last, n)))
      return { id, fund: exact[id] ?? run.slice(-n).reduce((v, m) => v * (1 + months[m]), 1) - 1, spy: now && then ? now / then - 1 : null }
    }),
  }
}
