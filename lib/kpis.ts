// The fund KPIs on Portfolio → Overview. Plain math with no data fetching, so
// the browser can run it again each time live prices come in. The server works
// out the bases (the fund a month ago, at the end of last year, and the S&P 500
// then) and the browser applies them to the live portfolio.
import type { Portfolio, Position } from '@/lib/portfolio'
import type { PortfolioSettings, Snapshot } from '@/lib/types'

export type KpiBases = {
  /** Fund value about a month ago, from the daily snapshots. */
  month: number | null
  /** Fund value at the end of last year: from the snapshots, else the PPG setting. */
  year: number | null
  yearFrom: 'snapshots' | 'manual' | null
  /** SPY at the end of last year, with the dividends since then taken into account. */
  spxYearStart: number | null
}

export type FundKpis = {
  value: number | null
  /** Today's change in dollars and percent of yesterday's total (Fidelity's "Today's gain/loss"). */
  dayChange: number | null
  oneDay: number | null
  /** Unrealized gain on today's holdings against their cost basis (Fidelity's "Total gain/loss"). */
  gain: number | null
  gainPct: number | null
  oneMonth: number | null
  ytd: number | null
  spxYtd: number | null
  /** YTD minus the S&P 500's YTD, in percentage points. */
  vsSpx: number | null
  best: Position | null
  worst: Position | null
}

const DAY = 86_400_000
const ms = (d: string) => Date.parse(`${d}T00:00:00Z`)

/** The same day one calendar month earlier ("2026-03-31" → "2026-02-28"). */
export function monthBefore(day: string) {
  const [y, m, d] = day.split('-').map(Number)
  const last = new Date(Date.UTC(y, m - 1, 0)).getUTCDate()
  const date = new Date(Date.UTC(m === 1 ? y - 1 : y, m === 1 ? 11 : m - 2, Math.min(d, last)))
  return date.toISOString().slice(0, 10)
}

/** Latest snapshot on or before `day`, if it's within a week of it. */
function valueOn(snapshots: Snapshot[], day: string) {
  let found: Snapshot | null = null
  for (const s of snapshots) if (s.snapshot_date <= day && (!found || s.snapshot_date > found.snapshot_date)) found = s
  return found && ms(day) - ms(found.snapshot_date) <= 7 * DAY ? Number(found.total_value) : null
}

export function kpiBases(snapshots: Snapshot[], settings: PortfolioSettings, today: string, spxYearStart: number | null): KpiBases {
  const year = Number(today.slice(0, 4))
  const fromSnapshots = valueOn(snapshots, `${year - 1}-12-31`)
  const manual = settings.year_start?.year === year && settings.year_start.value > 0 ? settings.year_start.value : null
  return {
    month: valueOn(snapshots, monthBefore(today)),
    year: fromSnapshots ?? manual,
    yearFrom: fromSnapshots ? 'snapshots' : manual ? 'manual' : null,
    spxYearStart,
  }
}

export function fundKpis(portfolio: Portfolio, bases: KpiBases, spxNow: number | null): FundKpis {
  const value = portfolio.hasValues ? portfolio.total : null
  const ytd = value !== null && bases.year ? value / bases.year - 1 : null
  const spxYtd = spxNow && bases.spxYearStart ? spxNow / bases.spxYearStart - 1 : null
  const ranked = portfolio.positions.filter(p => p.gainPct !== null).sort((a, b) => b.gainPct! - a.gainPct!)
  return {
    value,
    dayChange: value !== null && portfolio.dayChangePct !== null ? portfolio.dayChange : null,
    oneDay: value !== null ? portfolio.dayChangePct : null,
    gain: value !== null && portfolio.costCovered ? portfolio.gain : null,
    gainPct: value !== null && portfolio.cost > 0 ? portfolio.gain / portfolio.cost : null,
    oneMonth: value !== null && bases.month ? value / bases.month - 1 : null,
    ytd,
    spxYtd,
    vsSpx: ytd !== null && spxYtd !== null ? ytd - spxYtd : null,
    best: ranked[0] ?? null,
    worst: ranked.length > 1 ? ranked[ranked.length - 1] : null,
  }
}
