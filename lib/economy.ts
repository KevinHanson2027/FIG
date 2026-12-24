import 'server-only'
// The US economy in a few numbers, from free official data: the Dashboard's
// economy table and the "US economy" lines on Portfolio → Overview. FRED (the
// St. Louis Fed) has all of them. If it doesn't answer, the BLS, the New York
// Fed and DBnomics (an open copy of the BEA's data) fill in all but the yield
// curve. No API keys. A number with no source right now is left out.
import { unstable_cache } from 'next/cache'
import { calendarWindow, getMacroEvents } from '@/lib/calendar'
import { day, todayET } from '@/lib/format'
import { ask, savedPage } from '@/lib/outside'
import { periodLabel, yearOverYear, type Observation } from '@/lib/schedules'

type Every = 'day' | 'month' | 'quarter'

/* ---------- Sources ---------- */

/** Remembered for an hour, so a number released this morning shows up within
 *  the hour. A failed request isn't remembered. */
const hourly = <T,>(key: string, load: () => Promise<T>) =>
  unstable_cache(load, ['economy', key, String(Math.floor(Date.now() / 3_600_000))], { revalidate: 3600 })()

/** One value a week from a daily series, plus the latest and the days a rate was changed. */
function thin(rows: Observation[], steps: boolean) {
  const week = (d: string) => Math.floor((Date.parse(`${d}T00:00:00Z`) / 86_400_000 + 4) / 7) // Sunday to Saturday
  return rows.filter((r, i) => i === rows.length - 1 || week(rows[i + 1].period) !== week(r.period) || (steps && i > 0 && rows[i - 1].value !== r.value))
}

/** After FRED fails, leave it alone for half an hour and use the other sources. */
let fredRestUntil = 0

async function fred(id: string, every: Every): Promise<Observation[]> {
  try {
    return await hourly(id, async () => {
      if (Date.now() < fredRestUntil) throw new Error('FRED is resting')
      const res = await ask(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${id}&cosd=2015-01-01`, { wait: 6_000 })
      const rows = res.ok ? (await res.text()).trim().split(/\r?\n/).slice(1).map(line => line.split(',')) : []
      const out = rows.filter(([date, value]) => /^\d{4}-\d{2}-\d{2}$/.test(date) && value !== '' && Number.isFinite(Number(value))).map(([date, value]) => ({
        period: every === 'day' ? date : every === 'month' ? date.slice(0, 7) : `${date.slice(0, 4)}-Q${Math.ceil(Number(date.slice(5, 7)) / 3)}`,
        value: Number(value),
      }))
      if (out.length === 0) throw new Error(`FRED has nothing for ${id} (${res.status})`)
      return every === 'day' ? thin(out, id.startsWith('DFEDTAR')) : out
    })
  } catch {
    if (Date.now() >= fredRestUntil) fredRestUntil = Date.now() + 30 * 60_000
    return []
  }
}

/** A JSON file from another website, kept for 12 hours. Throws if it can't be read. */
const savedJson = async (url: string) => JSON.parse(await savedPage(url) ?? '')

async function bls(series: string): Promise<Observation[]> {
  try {
    const data = (await savedJson(`https://api.bls.gov/publicAPI/v1/timeseries/data/${series}`))?.Results?.series?.[0]?.data ?? []
    return data
      .filter((d: { period: string; value: string }) => /^M(0[1-9]|1[0-2])$/.test(d.period) && Number.isFinite(Number(d.value)))
      .map((d: { year: string; period: string; value: string }) => ({ period: `${d.year}-${d.period.slice(1)}`, value: Number(d.value) }))
      .sort((a: Observation, b: Observation) => a.period.localeCompare(b.period))
  } catch {
    return []
  }
}

async function dbnomics(path: string): Promise<Observation[]> {
  try {
    const doc = (await savedJson(`https://api.db.nomics.world/v22/series/${path}?observations=1`))?.series?.docs?.[0]
    const periods: string[] = doc?.period ?? []
    const values: (number | string)[] = doc?.value ?? []
    return periods.map((p, i) => ({ period: p, value: Number(values[i]) })).filter(o => o.period >= '2015' && Number.isFinite(o.value))
  } catch {
    return []
  }
}

/** The Fed's target range, day by day, from the New York Fed: two years of it. */
async function newYorkFed(): Promise<{ low: Observation[]; high: Observation[] }> {
  try {
    const today = todayET()
    const from = `${Number(today.slice(0, 4)) - 2}${today.slice(4, 7)}-01`
    const file = await savedJson(`https://markets.newyorkfed.org/api/rates/unsecured/effr/search.json?startDate=${from}&endDate=${today}`)
    const rows = (file?.refRates ?? []) as { effectiveDate: string; targetRateFrom: number; targetRateTo: number }[]
    const ordered = rows.filter(r => Number.isFinite(r.targetRateFrom) && Number.isFinite(r.targetRateTo)).sort((a, b) => a.effectiveDate.localeCompare(b.effectiveDate))
    const pick = (key: 'targetRateFrom' | 'targetRateTo') => thin(ordered.map(r => ({ period: r.effectiveDate, value: r[key] })), true)
    return { low: pick('targetRateFrom'), high: pick('targetRateTo') }
  } catch {
    return { low: [], high: [] }
  }
}

/* ---------- The numbers ---------- */

type Series = { fred: string; every: Every; yoy?: true; backup?: () => Promise<Observation[]> }

const SERIES = {
  cpi: { fred: 'CPIAUCNS', every: 'month', yoy: true, backup: () => bls('CUUR0000SA0') },
  pce: { fred: 'PCEPI', every: 'month', yoy: true, backup: () => dbnomics('BEA/NIPA-T20804/DPCERG-M') },
  core: { fred: 'PCEPILFE', every: 'month', yoy: true, backup: () => dbnomics('BEA/NIPA-T20804/DPCCRG-M') },
  ppi: { fred: 'PPIFID', every: 'month', yoy: true, backup: () => bls('WPUFD4') },
  jobs: { fred: 'UNRATE', every: 'month', backup: () => bls('LNS14000000') },
  gdp: { fred: 'A191RL1Q225SBEA', every: 'quarter', backup: () => dbnomics('BEA/NIPA-T10101/A191RL-Q') },
  curve: { fred: 'T10Y2Y', every: 'day' },
} satisfies Record<string, Series>
type SeriesKey = keyof typeof SERIES

/** One series in percent, oldest first; price indexes as the change from a year earlier. */
async function load(key: SeriesKey): Promise<Observation[]> {
  const s: Series = SERIES[key]
  let rows = await fred(s.fred, s.every)
  if (rows.length === 0 && s.backup) rows = await s.backup()
  return s.yoy ? yearOverYear(rows) : rows
}

export type Indicator = { key: string; label: string; value: number | null; period: string | null; kind: 'yoy' | 'level' | 'qoq' }

/** The "US economy" lines on Portfolio → Overview. */
export async function getEconomy(): Promise<Indicator[]> {
  const line = async (key: SeriesKey, label: string, kind: Indicator['kind']): Promise<Indicator> => {
    const last = (await load(key)).at(-1)
    return { key, label, value: last ? last.value / 100 : null, period: last ? periodLabel(last.period) : null, kind }
  }
  return Promise.all([
    line('pce', 'PCE inflation', 'yoy'),
    line('cpi', 'CPI inflation', 'yoy'),
    line('ppi', 'PPI (final demand)', 'yoy'),
    line('gdp', 'Real GDP growth', 'qoq'),
    line('jobs', 'Unemployment', 'level'),
  ])
}

export type EconomyRow = {
  key: string
  label: string
  /** One sentence on what it measures. */
  about: string
  every: Every
  latest: { text: string; period: string }
  previous: { text: string; period: string } | null
  /** The next release, if it's scheduled. */
  next: string | null
  /** For the chart, oldest first. Percent. */
  dates: string[]
  values: number[]
}

/** The table's rows in order. `release` is the calendar's name for it (lib/calendar.ts). */
const ROWS: { key: SeriesKey; label: string; about: string; digits: number; release?: string }[] = [
  { key: 'cpi', label: 'Inflation (CPI)', digits: 1, release: 'CPI', about: 'How much more people pay for everyday goods and services than a year earlier.' },
  { key: 'core', label: 'Core PCE inflation', digits: 1, release: 'PCE inflation', about: 'The Fed’s preferred measure of inflation, which leaves out food and energy. Its goal for inflation is 2%.' },
  { key: 'ppi', label: 'Producer prices (PPI)', digits: 1, release: 'PPI', about: 'What businesses are paid for what they sell, compared with a year earlier. It often moves before consumer prices do.' },
  { key: 'jobs', label: 'Unemployment', digits: 1, release: 'Jobs report', about: 'The share of people in the labor force who are looking for a job.' },
  { key: 'gdp', label: 'Real GDP growth', digits: 1, release: 'GDP', about: 'How fast the economy grew from the quarter before, after inflation and at a yearly pace.' },
  { key: 'curve', label: '10-yr minus 2-yr Treasury', digits: 2, about: 'The yield curve. Below zero means short-term rates are above long-term ones, which has often come before a recession.' },
]

/** The first day a period covers: "2026-Q3" → "2026-07-01". */
const firstDay = (period: string) => {
  const [y, p] = period.split('-')
  return p.startsWith('Q') ? `${y}-${String(Number(p[1]) * 3 - 2).padStart(2, '0')}-01` : period.length === 7 ? `${period}-01` : period
}
const label = (period: string) => (period.length === 10 ? day(period, false) : periodLabel(period))

export async function getEconomyTable(): Promise<EconomyRow[]> {
  const today = todayET()
  const { from, to } = calendarWindow(today)
  const [rates, events, ...series] = await Promise.all([targetRate(), getMacroEvents(from, to), ...ROWS.map(r => load(r.key))])
  const next = (release?: string) => events.filter(e => e.title === release && e.date >= today).map(e => e.date).sort()[0] ?? null

  const rows = ROWS.flatMap((r, i): EconomyRow[] => {
    const obs = series[i]
    const last = obs.at(-1)
    if (!last) return []
    const { every } = SERIES[r.key]
    // The release before it, or for a daily number, a month earlier.
    const month = new Date(Date.parse(`${firstDay(last.period)}T00:00:00Z`) - 30 * 86_400_000).toISOString().slice(0, 10)
    const before = every === 'day' ? obs.findLast(o => o.period <= month) : obs.at(-2)
    const show = (o: Observation) => ({ text: `${o.value.toFixed(r.digits).replace('-', '−')}%`, period: label(o.period) })
    return [{
      key: r.key, label: r.label, about: r.about, every,
      latest: show(last), previous: before ? show(before) : null, next: next(r.release),
      dates: obs.map(o => firstDay(o.period)), values: obs.map(o => o.value),
    }]
  })
  return rates ? [{ ...rates, next: next('FOMC rate decision') }, ...rows] : rows
}

/** The Fed's target range now and before its last change. */
async function targetRate(): Promise<Omit<EconomyRow, 'next'> | null> {
  let [low, high] = await Promise.all([fred('DFEDTARL', 'day'), fred('DFEDTARU', 'day')])
  if (!low.length || !high.length) ({ low, high } = await newYorkFed())
  const last = high.at(-1)
  if (!last || !low.length) return null
  const range = (o: Observation) => `${(low.findLast(l => l.period <= o.period) ?? low[0]).value.toFixed(2)}–${o.value.toFixed(2)}%`
  const before = high.findLastIndex(o => o.value !== last.value)
  return {
    key: 'fed', label: 'Fed funds rate', every: 'day',
    about: 'The range the Fed sets for overnight loans between banks. Other interest rates tend to follow it. The chart shows the top of the range.',
    latest: { text: range(last), period: before >= 0 ? `Since ${day(high[before + 1].period, high[before + 1].period.slice(0, 4) !== last.period.slice(0, 4))}` : label(last.period) },
    previous: before >= 0 ? { text: range(high[before]), period: `Until ${day(high[before + 1].period, high[before + 1].period.slice(0, 4) !== last.period.slice(0, 4))}` } : null,
    dates: high.map(o => o.period), values: high.map(o => o.value),
  }
}
