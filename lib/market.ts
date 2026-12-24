import 'server-only'
import { unstable_cache } from 'next/cache'
import type { Quote } from '@/lib/types'
import type { SecurityInfo } from '@/lib/fidelity'
import { isForeign, isKnownMarket, isSymbol } from '@/lib/markets'
import { ask, isResting, type AskOptions } from '@/lib/outside'
import { rangeStart, type ChartData, type RangeId } from '@/lib/ranges'
import { todayET } from '@/lib/format'

// Free market data from Yahoo Finance's public chart endpoints (no API key).
//
// Prices are always fetched fresh. They used to go through Next.js's data
// cache, which serves the saved copy and refreshes it in the background, so
// the first person to open a page after a quiet spell saw prices from the
// previous visit, sometimes days old. Now each server instance only remembers
// a quote for a few seconds, enough to share one fetch between the parts of
// a page and the people looking at it at the same moment. Open pages ask for
// fresh prices every 10 seconds through /api/quotes (components/portal/live-quotes).

const YAHOO = 'Yahoo Finance'
/** Asks one of Yahoo's addresses. When they stop answering, or say "too many requests", all are left alone together. */
const yahoo = (url: string, { headers, ...options }: AskOptions = {}) => ask(url, { source: YAHOO, headers: { Accept: 'application/json', ...headers }, ...options })
const resting = () => isResting(YAHOO)

function chunk<T>(items: T[], size: number) {
  const out: T[][] = []
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size))
  return out
}

/** Short-lived memory shared by requests on the same server instance. */
function memory<T>(ttl: number, limit = 400) {
  const entries = new Map<string, { at: number; value: T }>()
  return {
    get(key: string) {
      const hit = entries.get(key)
      return hit && Date.now() - hit.at < ttl ? hit.value : undefined
    },
    set(key: string, value: T) {
      if (entries.size >= limit) {
        const now = Date.now()
        for (const [k, v] of entries) if (now - v.at >= ttl) entries.delete(k)
        if (entries.size >= limit) entries.clear()
      }
      entries.set(key, { at: Date.now(), value })
    },
  }
}

const QUOTE_TTL = 5_000
/** How long to wait for a price or a name before giving up on that request. */
const QUOTE_WAIT = 5_000
const recentQuotes = memory<Quote>(QUOTE_TTL)
/** The last good quote per symbol, used for a while if Yahoo stops answering. */
const lastGood = memory<Quote>(15 * 60_000, 600)

/** Latest price and day change for up to hundreds of symbols (20 per request).
 *  A symbol Yahoo doesn't return is asked for again, then through the chart
 *  endpoint, so one bad response doesn't drop holdings out of the totals. If
 *  Yahoo doesn't answer or is rate-limiting, the last good quote (up to 15
 *  minutes old, with its real time) is returned instead. */
export async function getQuotes(symbols: (string | null | undefined)[]): Promise<Record<string, Quote>> {
  const unique = [...new Set(symbols.filter(Boolean).map(s => s!.trim().toUpperCase()))]
  if (unique.length === 0) return {}
  const out: Record<string, Quote> = {}
  let need: string[] = []
  for (const s of unique) {
    const hit = recentQuotes.get(s)
    if (hit) out[s] = hit
    else need.push(s)
  }
  const fetched: Record<string, Quote> = {}
  for (let attempt = 0; attempt < 2 && need.length && !resting(); attempt++) {
    const parts = await Promise.all([
      ...chunk(need.filter(s => !isForeign(s)), 20).map(list => fetchSpark(list)),
      ...chunk(need.filter(isForeign), 20).map(list => fetchSpark(list, true)),
    ])
    for (const part of parts) Object.assign(fetched, part)
    need = need.filter(s => !fetched[s])
  }
  if (need.length && !resting()) {
    const singles = await Promise.all(need.slice(0, 12).map(fetchChartQuote))
    for (const q of singles) if (q) fetched[q.symbol] = q
  }
  for (const [s, q] of Object.entries(fetched)) {
    out[s] = q
    recentQuotes.set(s, q)
    lastGood.set(s, q)
  }
  for (const s of unique) {
    if (out[s]) continue
    const old = lastGood.get(s)
    if (old) out[s] = old
  }
  return out
}

type YahooMeta = {
  symbol?: string
  regularMarketPrice?: number
  chartPreviousClose?: number
  previousClose?: number
  regularMarketTime?: number
  gmtoffset?: number
  currentTradingPeriod?: { regular?: { start?: number; end?: number } }
  shortName?: string
  longName?: string
  fiftyTwoWeekHigh?: number
  fiftyTwoWeekLow?: number
}

function quoteFrom(symbol: string, meta: YahooMeta): Quote | null {
  const price = typeof meta.regularMarketPrice === 'number' ? meta.regularMarketPrice : null
  if (price === null) return null
  const prev = meta.chartPreviousClose ?? meta.previousClose ?? null
  const change = prev !== null ? price - prev : null
  return {
    symbol: symbol.toUpperCase(),
    name: meta.shortName ?? meta.longName ?? null,
    price,
    previousClose: prev,
    change,
    changePct: change !== null && prev ? change / prev : null,
    high52: meta.fiftyTwoWeekHigh ?? null,
    low52: meta.fiftyTwoWeekLow ?? null,
    time: typeof meta.regularMarketTime === 'number' ? meta.regularMarketTime * 1000 : null,
  }
}

type Bars = { timestamp?: number[]; indicators?: { quote?: { close?: (number | null)[] }[] } }

/** The day a price belongs to, where it trades. The two extra hours keep a bar
 *  stamped midnight on its own day when the clocks have since changed. */
const localDay = (seconds: number, offset = 0) => new Date((seconds + offset + 7200) * 1000).toISOString().slice(0, 10)

/** The last daily close before the day of the latest price. For indexes outside
 *  the US, Yahoo's own "previous close" is often two or three days old. */
function closeBefore(bars: Bars, meta: YahooMeta) {
  const closes = bars.indicators?.quote?.[0]?.close ?? []
  const last = localDay(meta.regularMarketTime ?? 0, meta.gmtoffset)
  let found: number | null = null
  ;(bars.timestamp ?? []).forEach((t, i) => {
    const c = closes[i]
    if (typeof c === 'number' && localDay(t, meta.gmtoffset) < last) found = c
  })
  return found
}

async function fetchSpark(symbols: string[], foreign = false): Promise<Record<string, Quote>> {
  const url = `https://query1.finance.yahoo.com/v7/finance/spark?symbols=${encodeURIComponent(symbols.join(','))}&range=${foreign ? '10d' : '1d'}&interval=1d`
  try {
    const res = await yahoo(url, { wait: QUOTE_WAIT })
    if (!res.ok) return {}
    const json = await res.json()
    const out: Record<string, Quote> = {}
    for (const r of json?.spark?.result ?? []) {
      const bars = r?.response?.[0]
      const meta = bars?.meta
      if (!meta || !r.symbol) continue
      const q = quoteFrom(String(r.symbol), foreign ? { ...meta, chartPreviousClose: closeBefore(bars, meta) ?? undefined } : meta)
      if (q) out[q.symbol] = q
    }
    return out
  } catch {
    return {}
  }
}

/** One symbol through the chart endpoint, for symbols the batch call missed. */
async function fetchChartQuote(symbol: string): Promise<Quote | null> {
  const url = `https://query2.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=1d&interval=1d`
  try {
    const res = await yahoo(url, { wait: QUOTE_WAIT })
    if (!res.ok) return null
    const meta = (await res.json())?.chart?.result?.[0]?.meta
    return meta ? quoteFrom(symbol, meta) : null
  } catch {
    return null
  }
}

export type History = { symbol: string; dates: string[]; closes: number[] }
export type HistoryRange = '6mo' | '1y' | '2y' | '5y' | '10y' | 'max'

const recentHistory = memory<History>(30 * 60_000, 300)

/** Daily closes, adjusted for dividends unless `priceOnly`. Fetched fresh and
 *  remembered for 30 minutes on the server instance. */
export async function getHistory(symbol: string, range: HistoryRange = '1y', priceOnly = false): Promise<History | null> {
  const key = `${symbol.toUpperCase()}|${range}|${priceOnly ? 'price' : 'adj'}`
  const hit = recentHistory.get(key)
  if (hit) return hit
  // Asked for "max", Yahoo answers with one price a month; asked from 1970, with one a day.
  const span = range === 'max' ? `period1=0&period2=${Math.floor(Date.now() / 1000)}` : `range=${range}`
  const url = `https://query2.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?${span}&interval=1d`
  try {
    const res = await yahoo(url)
    if (!res.ok) return null
    const json = await res.json()
    const result = json?.chart?.result?.[0]
    const stamps: number[] = result?.timestamp ?? []
    const closes: (number | null)[] = (!priceOnly && result?.indicators?.adjclose?.[0]?.adjclose) || result?.indicators?.quote?.[0]?.close || []
    const dates: string[] = []
    const values: number[] = []
    stamps.forEach((t, i) => {
      const c = closes[i]
      if (typeof c === 'number' && Number.isFinite(c)) {
        dates.push(new Date(t * 1000).toISOString().slice(0, 10))
        values.push(c)
      }
    })
    if (!values.length) return null
    const history = { symbol: symbol.toUpperCase(), dates, closes: values }
    recentHistory.set(key, history)
    return history
  } catch {
    return null
  }
}

const recentCharts = memory<ChartData>(60_000, 200)
const slowCharts = memory<ChartData>(10 * 60_000, 300)
const seconds = (day: string) => Date.parse(`${day}T00:00:00Z`) / 1000

/** Prices for a chart over one range (lib/ranges.ts), split-adjusted, without
 *  dividends, like the gains on Fidelity. `from` is the day FIG first bought
 *  it, for the "since bought" range. Null if Yahoo has nothing or didn't answer. */
export async function getChart(symbol: string, range: RangeId, from: string | null = null): Promise<ChartData | null> {
  const s = symbol.toUpperCase()
  const today = todayET()
  const intraday = range === '1d' || range === '1w'
  const key = `${s}|${range}|${range === 'held' ? from : ''}|${today}`
  const store = intraday ? recentCharts : slowCharts
  const hit = store.get(key)
  if (hit) return hit

  const start = rangeStart(range, today, from)
  if (!intraday && !start) return null
  const days = start ? (seconds(today) - seconds(start)) / 86_400 : 0
  const interval = range === '1d' ? '5m' : range === '1w' ? '30m' : days <= 750 ? '1d' : days <= 2600 ? '1wk' : '1mo'
  // A few days early, to be sure of a close on or before the first day.
  const period = intraday ? `range=${range === '1d' ? '1d' : '5d'}` : `period1=${Math.max(0, seconds(start!) - 10 * 86_400)}&period2=${Math.floor(Date.now() / 1000)}`
  const url = `https://query2.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(s)}?${period}&interval=${interval}`
  try {
    const [res, quotes] = await Promise.all([
      yahoo(url),
      range === '1d' ? getQuotes([s]) : null,
    ])
    if (!res.ok) return null
    const result = (await res.json())?.chart?.result?.[0] as (Bars & { meta: YahooMeta }) | undefined
    if (!result) return null
    const offset = result.meta.gmtoffset ?? 0
    const closes = result.indicators?.quote?.[0]?.close ?? []
    let points = (result.timestamp ?? []).flatMap((t, i) => {
      const p = closes[i]
      return typeof p === 'number' && Number.isFinite(p) ? [{ t, p }] : []
    })
    let whole = false
    if (range === '1d') {
      // Some indexes come with the day before as well: keep the latest day,
      // unless Yahoo only has its last price.
      const last = points.length ? localDay(points[points.length - 1].t, offset) : ''
      const latest = points.filter(x => localDay(x.t, offset) === last)
      whole = latest.length > 2
      if (whole) points = latest
    } else if (!intraday) {
      points = points.map(x => ({ t: seconds(localDay(x.t, offset)), p: x.p }))
      // Start at the last close on or before the first day.
      const first = points.findIndex(x => x.t > seconds(start!))
      if (first > 0) points = points.slice(first - 1)
      // Yahoo can list today twice (the day's bar and the latest price): keep the latest.
      points = points.filter((x, i) => i === points.length - 1 || x.t !== points[i + 1].t)
    }
    if (points.length === 0) return null
    const regular = result.meta.currentTradingPeriod?.regular
    const data: ChartData = {
      symbol: s, range, intraday, offset,
      t: points.map(x => x.t),
      p: points.map(x => x.p),
      step: intraday ? 'minutes' : interval === '1d' ? 'day' : interval === '1wk' ? 'week' : 'month',
      before: range === '1d' ? quotes?.[s]?.previousClose ?? result.meta.chartPreviousClose ?? null : null,
      session: whole && regular?.start && regular.end ? regular.end - regular.start : null,
    }
    store.set(key, data)
    return data
  } catch {
    return null
  }
}

export type SymbolMatch = { symbol: string; name: string; type: string }

const recentMatches = memory<SymbolMatch[]>(86_400_000, 500)

/** Stocks, funds and indexes whose name or ticker matches (US listings). Remembered a day. */
export async function searchSymbols(query: string): Promise<SymbolMatch[]> {
  const key = query.toUpperCase()
  const hit = recentMatches.get(key)
  if (hit) return hit
  const url = `https://query2.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(query)}&quotesCount=12&newsCount=0&listsCount=0&lang=en-US&region=US`
  try {
    const res = await yahoo(url, { wait: QUOTE_WAIT })
    if (!res.ok) return []
    const types: Record<string, string> = { EQUITY: 'Stock', ETF: 'ETF', INDEX: 'Index', MUTUALFUND: 'Fund' }
    const out: SymbolMatch[] = []
    for (const q of (await res.json())?.quotes ?? []) {
      const symbol = String(q.symbol ?? '').toUpperCase()
      // A dot means a foreign listing priced in another currency (NKE.DE).
      const usual = types[q.quoteType] && !symbol.includes('.')
      if (!isSymbol(symbol) || !(usual || isKnownMarket(symbol))) continue
      out.push({ symbol, name: String(q.longname || q.shortname || symbol).replace(/\s+/g, ' ').trim(), type: types[q.quoteType] ?? 'Market' })
    }
    recentMatches.set(key, out.slice(0, 7))
    return out.slice(0, 7)
  } catch {
    return []
  }
}

const recentCloses = memory<History | 'none'>(6 * 3_600_000, 300)

/** Daily closes (price only, split-adjusted) from `from` to today. Remembered 6 hours.
 *  'none': Yahoo has no such symbol; null: it couldn't be reached. */
async function closesSince(symbol: string, from: string): Promise<History | 'none' | null> {
  const key = `${symbol.toUpperCase()}|${from}`
  const hit = recentCloses.get(key)
  if (hit) return hit
  const period1 = Math.floor(Date.parse(`${from}T00:00:00Z`) / 1000)
  const period2 = Math.floor(Date.now() / 1000)
  const url = `https://query2.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?period1=${period1}&period2=${period2}&interval=1d`
  try {
    const res = await yahoo(url)
    if (res.status === 404) { recentCloses.set(key, 'none'); return 'none' }
    if (!res.ok) return null
    const result = (await res.json())?.chart?.result?.[0]
    const stamps: number[] = result?.timestamp ?? []
    const closes: (number | null)[] = result?.indicators?.quote?.[0]?.close ?? []
    const history: History = { symbol: symbol.toUpperCase(), dates: [], closes: [] }
    stamps.forEach((t, i) => {
      const c = closes[i]
      if (typeof c === 'number' && Number.isFinite(c)) {
        history.dates.push(new Date(t * 1000).toISOString().slice(0, 10))
        history.closes.push(c)
      }
    })
    recentCloses.set(key, history.closes.length ? history : 'none')
    return history.closes.length ? history : 'none'
  } catch {
    return null
  }
}

/** Each symbol's close on (or just before) each of the given days; null when
 *  its price history doesn't reach back that far. A few symbols at a time, so
 *  Yahoo isn't hit with dozens of requests at once. */
export async function getClosesOn<K extends string>(symbols: string[], days: Record<K, string>): Promise<Record<string, Partial<Record<K, number | null>>>> {
  const entries = Object.entries(days) as [K, string][]
  const earliest = entries.map(([, d]) => d).sort()[0]
  if (!earliest) return {}
  const from = new Date(Date.parse(`${earliest}T00:00:00Z`) - 10 * 86_400_000).toISOString().slice(0, 10)
  const out: Record<string, Partial<Record<K, number | null>>> = {}
  for (const batch of chunk([...new Set(symbols.map(s => s.trim().toUpperCase()))].filter(Boolean), 8)) {
    await Promise.all(batch.map(async symbol => {
      const history = await closesSince(symbol, from)
      if (!history) return // couldn't be reached: left out, so the caller knows to ask again soon
      const row: Partial<Record<K, number | null>> = {}
      for (const [k, day] of entries) {
        if (history === 'none') { row[k] = null; continue }
        let close: number | null = null
        for (let i = 0; i < history.dates.length && history.dates[i] <= day; i++) close = history.closes[i]
        row[k] = close
      }
      out[symbol] = row
    }))
  }
  return out
}

const knownSecurities = memory<SecurityInfo>(86_400_000)

/** Name, sector and type for tickers new to the portfolio (Yahoo search). Remembered a day. */
export async function getSecurityInfo(symbols: string[]): Promise<Record<string, SecurityInfo>> {
  const out: Record<string, SecurityInfo> = {}
  await Promise.all([...new Set(symbols.map(s => s.toUpperCase()))].slice(0, 25).map(async symbol => {
    const known = knownSecurities.get(symbol)
    if (known) { out[symbol] = known; return }
    const url = `https://query2.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(symbol)}&quotesCount=5&newsCount=0&listsCount=0`
    try {
      const res = await yahoo(url, { wait: QUOTE_WAIT })
      if (!res.ok) return
      const json = await res.json()
      const q = (json?.quotes ?? []).find((x: { symbol?: string }) => x.symbol?.toUpperCase() === symbol)
      if (!q) return
      const type = String(q.quoteType ?? '').toUpperCase()
      out[symbol] = {
        name: (q.longname || q.shortname || null)?.replace(/\s*\(The\)$/i, '') ?? null,
        sector: q.sector ?? null,
        type: type === 'ETF' ? 'etf' : type === 'MUTUALFUND' ? 'fund' : type === 'EQUITY' ? 'equity' : null,
      }
      knownSecurities.set(symbol, out[symbol])
    } catch { /* unknown ticker or Yahoo unavailable: the preview asks instead */ }
  }))
  return out
}

// Yahoo's quote endpoint (which carries earnings dates) needs a session
// cookie and a "crumb". Get one when needed and reuse it for a few hours.
type YahooSession = { cookie: string; crumb: string }
let yahooSession: { at: number; value: Promise<YahooSession | null> } | null = null

async function newYahooSession(): Promise<YahooSession | null> {
  try {
    const first = await yahoo('https://fc.yahoo.com', { headers: { Accept: '*/*' }, redirect: 'manual', wait: QUOTE_WAIT })
    const cookie = (first.headers.getSetCookie?.() ?? []).map(c => c.split(';')[0]).join('; ')
    const res = await yahoo('https://query2.finance.yahoo.com/v1/test/getcrumb', { headers: { Accept: '*/*', cookie }, wait: QUOTE_WAIT })
    const crumb = (await res.text()).trim()
    return !res.ok || !cookie || !crumb || crumb.length > 40 || /[<\s]/.test(crumb) ? null : { cookie, crumb }
  } catch {
    return null
  }
}

/** Parts of a page that need one at the same moment share it. */
async function getYahooSession(fresh = false) {
  if (!fresh && yahooSession && Date.now() - yahooSession.at < 4 * 3_600_000) return yahooSession.value
  const session = { at: Date.now(), value: newYahooSession() }
  yahooSession = session
  const value = await session.value
  if (!value && yahooSession === session) yahooSession = null // try again next time
  return value
}

/** One part ("module") of what Yahoo knows about a symbol. Null if it didn't answer. */
async function quoteSummary(symbol: string, module: string) {
  for (const fresh of [false, true]) {
    const session = await getYahooSession(fresh)
    if (!session) return null
    const url = `https://query2.finance.yahoo.com/v10/finance/quoteSummary/${encodeURIComponent(symbol)}?modules=${module}&crumb=${encodeURIComponent(session.crumb)}`
    try {
      const res = await yahoo(url, { headers: { cookie: session.cookie } })
      if (res.status === 401 || res.status === 403) continue // session expired: try once more with a new one
      if (!res.ok) return null
      return (await res.json())?.quoteSummary?.result?.[0]?.[module] ?? null
    } catch {
      return null
    }
  }
  return null
}

/** A company's website ("https://www.nike.com"), from Yahoo's profile. Null for funds and unknown tickers. */
export async function getCompanyWebsite(symbol: string): Promise<string | null> {
  const site = (await quoteSummary(symbol, 'assetProfile'))?.website
  try {
    return typeof site === 'string' && /^https?:\/\//i.test(site) ? new URL(site).origin : null
  } catch {
    return null
  }
}

/** How much of a fund's stocks is in each sector, by Yahoo's names for them
 *  ({ technology: 0.34, … }). Empty if Yahoo didn't answer. */
export async function getFundSectors(fund: string): Promise<Record<string, number>> {
  const list = (await quoteSummary(fund, 'topHoldings'))?.sectorWeightings
  if (!Array.isArray(list)) return {}
  const shares = list.flatMap(o => Object.entries(o as Record<string, number | { raw?: number }>))
    .map(([sector, v]) => [sector, Number(typeof v === 'number' ? v : v?.raw)] as const)
  return Object.fromEntries(shares.filter(([, share]) => share > 0))
}

export type EarningsDate = { symbol: string; date: string; estimate: boolean; time: 'before open' | 'after close' | null }

/** Last and next earnings dates for up to 100 tickers (Eastern dates). Kept
 *  for six hours. Empty if Yahoo didn't answer. */
export async function getEarningsDates(symbols: string[]): Promise<EarningsDate[]> {
  const list = [...new Set(symbols.map(s => s.trim().toUpperCase()).filter(s => /^[A-Z0-9.\-]{1,10}$/.test(s)))].slice(0, 100).sort()
  if (list.length === 0) return []
  try {
    return await unstable_cache(() => fetchEarningsDates(list), ['yahoo-earnings-dates', list.join(',')], { revalidate: 21600 })()
  } catch {
    return []
  }
}

/** Throws if Yahoo didn't answer, so that isn't remembered. */
async function fetchEarningsDates(list: string[]): Promise<EarningsDate[]> {
  const etDay = (sec: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date(sec * 1000))
  const etHour = (sec: number) => Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', hourCycle: 'h23' }).format(new Date(sec * 1000)))
  for (const fresh of [false, true]) {
    const session = await getYahooSession(fresh)
    if (!session) break
    const url = `https://query2.finance.yahoo.com/v7/finance/quote?symbols=${encodeURIComponent(list.join(','))}`
      + `&fields=earningsTimestamp,earningsTimestampStart,earningsTimestampEnd,isEarningsDateEstimate&crumb=${encodeURIComponent(session.crumb)}`
    const res = await yahoo(url, { headers: { cookie: session.cookie } })
    if (res.status === 401 || res.status === 403) continue // session expired: try once more with a new one
    if (!res.ok) break
    const json = await res.json()
    const out: EarningsDate[] = []
    for (const q of json?.quoteResponse?.result ?? []) {
      const seen = new Set<string>()
      const estimate = Boolean(q.isEarningsDateEstimate)
      for (const [ts, isEstimate] of [[q.earningsTimestamp, false], [q.earningsTimestampStart, estimate], [q.earningsTimestampEnd, estimate]] as [number | undefined, boolean][]) {
        if (typeof ts !== 'number' || !ts) continue
        const date = etDay(ts)
        if (seen.has(date)) continue
        seen.add(date)
        const hour = etHour(ts)
        out.push({ symbol: String(q.symbol).toUpperCase(), date, estimate: isEstimate, time: isEstimate || hour === 0 ? null : hour < 12 ? 'before open' : 'after close' })
      }
    }
    return out
  }
  throw new Error('Yahoo has no earnings dates right now')
}

export type EconomicRelease = { date: string; time: string; name: string; period: string | null }

const ECON_NAMES: [RegExp, string][] = [
  [/^CPI MM, SA$/i, 'CPI'],
  [/^PPI Final Demand MM$/i, 'PPI'],
  [/^Non-Farm Payrolls$/i, 'Jobs report'],
  [/^JOLTS/i, 'JOLTS'],
  [/^Retail Sales MM$/i, 'Retail sales'],
  [/^GDP (Advance|2nd Estimate|3rd Estimate|Final)/i, 'GDP'],
  [/^PCE Price Index MM/i, 'PCE inflation'],
]

/** Major US economic releases from Yahoo's economic calendar (Eastern dates).
 *  Throws if Yahoo didn't answer, so that isn't remembered. */
async function fetchEconomicReleases(from: string, to: string): Promise<EconomicRelease[]> {
  const session = await getYahooSession()
  if (!session) throw new Error('No Yahoo session')
  const out: EconomicRelease[] = []
  const et = (iso: string) => {
    const d = new Date(iso.endsWith('Z') ? iso : `${iso}Z`)
    return {
      date: new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(d),
      time: d.toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' }),
    }
  }
  for (let offset = 0; offset < 1000; offset += 250) {
    const body = {
      sortType: 'ASC', entityIdType: 'economic_event', sortField: 'startdatetime',
      includeFields: ['econ_release', 'country_code', 'startdatetime', 'period'],
      query: { operator: 'and', operands: [
        { operator: 'gte', operands: ['startdatetime', from] },
        { operator: 'lte', operands: ['startdatetime', to] },
        { operator: 'eq', operands: ['country_code', 'US'] },
      ] },
      offset, size: 250,
    }
    const res = await yahoo(`https://query1.finance.yahoo.com/v1/finance/visualization?lang=en-US&region=US&crumb=${encodeURIComponent(session.crumb)}`, {
      method: 'POST',
      headers: { cookie: session.cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    if (!res.ok) throw new Error(`Yahoo’s economic calendar answered ${res.status}`)
    const doc = (await res.json())?.finance?.result?.[0]?.documents?.[0]
    const cols: string[] = (doc?.columns ?? []).map((c: { id: string }) => c.id)
    const rows: unknown[][] = doc?.rows ?? []
    for (const row of rows) {
      const r = Object.fromEntries(cols.map((c, i) => [c, row[i]])) as { econ_release?: string; startdatetime?: string; period?: string }
      const rule = ECON_NAMES.find(([re]) => re.test(r.econ_release ?? ''))
      if (!rule || !r.startdatetime) continue
      out.push({ ...et(r.startdatetime), name: rule[1], period: r.period || null })
    }
    if (rows.length < 250) break
  }
  return out
}

/** Cached for six hours across requests. */
export const getEconomicReleases = unstable_cache(fetchEconomicReleases, ['yahoo-economic-releases'], { revalidate: 21600 })

/** Fetch many histories with limited concurrency. */
export async function getHistories(symbols: string[], range: HistoryRange = '1y') {
  const unique = [...new Set(symbols.map(s => s.toUpperCase()))]
  const out: Record<string, History> = {}
  let next = 0
  async function worker() {
    while (next < unique.length) {
      const symbol = unique[next++]
      const h = await getHistory(symbol, range)
      if (h) out[symbol] = h
    }
  }
  await Promise.all(Array.from({ length: Math.min(6, unique.length) }, worker))
  return out
}

export type NewsItem = { title: string; link: string; publishedAt: string | null; source: string; summary: string | null; symbol?: string }

const character = (code: number) => (code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '')

function decode(s: string) {
  return s
    .trim()
    .replace(/^<!\[CDATA\[|\]\]>$/g, '')
    .replace(/&amp;(?=#|[a-z]+;)/gi, '&')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&nbsp;/g, ' ')
    .replace(/&#x([0-9a-f]{1,6});/gi, (_, n) => character(parseInt(n, 16)))
    .replace(/&#(\d{1,7});/g, (_, n) => character(Number(n)))
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim()
}

function tag(xml: string, name: string) {
  const m = xml.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, 'i'))
  return m ? decode(m[1]) : null
}

const SOURCES: Record<string, string> = {
  'finance.yahoo.com': 'Yahoo Finance', 'cnbc.com': 'CNBC', 'marketwatch.com': 'MarketWatch', 'federalreserve.gov': 'Federal Reserve',
  'investors.com': 'Investor’s Business Daily', 'fool.com': 'Motley Fool', 'wsj.com': 'Wall Street Journal', 'barrons.com': 'Barron’s',
  'reuters.com': 'Reuters', 'bloomberg.com': 'Bloomberg', 'thestreet.com': 'TheStreet', 'benzinga.com': 'Benzinga', 'zacks.com': 'Zacks',
  'forbes.com': 'Forbes', 'fortune.com': 'Fortune', 'investopedia.com': 'Investopedia', 'morningstar.com': 'Morningstar', '247wallst.com': '24/7 Wall St.',
}

async function fetchFeed(url: string): Promise<NewsItem[]> {
  const res = await ask(url, { wait: 6_000 })
  if (!res.ok) throw new Error(`Feed answered ${res.status}`)
  const xml = await res.text()
  const items: NewsItem[] = []
  for (const block of xml.match(/<item[ >][\s\S]*?<\/item>/gi) ?? []) {
    const title = tag(block, 'title')
    const link = tag(block, 'link')
    if (!title || !link || !/^https?:\/\//i.test(link)) continue
    const time = Date.parse(tag(block, 'pubDate') ?? '')
    let host = ''
    try { host = new URL(link).hostname.replace(/^www\./, '') } catch { /* ignore */ }
    const summary = tag(block, 'description')?.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 400)
    items.push({ title, link, publishedAt: Number.isFinite(time) ? new Date(time).toISOString() : null, source: SOURCES[host] ?? host, summary: summary || null })
    if (items.length >= 40) break
  }
  return items
}

/** One RSS feed, read again every few minutes. The time is part of the cache
 *  key: otherwise the first person back after a quiet spell would get the
 *  headlines from the last visit. Empty if the feed didn't answer. */
export async function readFeed(url: string, minutes = 15): Promise<NewsItem[]> {
  const slot = String(Math.floor(Date.now() / (minutes * 60_000)))
  try {
    return await unstable_cache(() => fetchFeed(url), ['news-feed', url, slot], { revalidate: minutes * 60 })()
  } catch {
    return []
  }
}

/** One ticker's Yahoo Finance feed. */
async function newsFeed(symbol: string): Promise<NewsItem[]> {
  const items = await readFeed(`https://feeds.finance.yahoo.com/rss/2.0/headline?s=${encodeURIComponent(symbol)}&region=US&lang=en-US`)
  return items.map(n => ({ ...n, symbol }))
}

// Words in security names that don't identify the company.
const NAME_FILLER = new Set(['THE', 'AMERICAN', 'BANK', 'INTERNATIONAL', 'GENERAL', 'UNITED', 'FIRST', 'NATIONAL', 'GLOBAL',
  'ISHARES', 'VANGUARD', 'SPDR', 'SELECT', 'SECTOR', 'INVESCO', 'SCHWAB', 'FIDELITY', 'TRUST', 'FUND', 'INDEX',
  'CORP', 'CORPORATION', 'INC', 'COMPANY', 'GROUP', 'HOLDINGS', 'HOLDING', 'CLASS', 'SHARES', 'COMMON', 'STOCK'])

/** The word a headline would use for a company: "NVIDIA CORPORATION COM" → "NVIDIA". */
function nameKey(name: string | undefined) {
  return (name ?? '').toUpperCase().split(/[^A-Z]+/).find(w => w.length >= 4 && !NAME_FILLER.has(w)) ?? null
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Stock-tip sites that Yahoo mixes in with the news. */
const TIP_SITES = /motley fool|24\/7 wall|trefis|tikr\.com|marketbeat|barchart|stocktwits|zacks|insider ?monkey|simply ?wall|gurufocus|seeking ?alpha/i
/** "Here's how much a $1,000 investment 10 years ago would be worth." */
const WHAT_IF = /\bhow much (?:you(?:'|’)?d|you would|money|an? (?:\$|investment))|\bif you(?:'|’)?d? (?:had )?invested\b|\$[\d,]+ (?:invested|investment) in\b/i

/** Headlines about a set of tickers, newest first. Each ticker's feed is read
 *  separately (Yahoo pads multi-ticker feeds with unrelated stories), only
 *  stories that name the company or ticker are kept, and no ticker gets more
 *  than `perTicker`. `names` maps ticker → security name. Cached 15 minutes. */
export async function getNews(symbols: (string | null | undefined)[], limit = 8, names: Record<string, string> = {}, perTicker?: number): Promise<NewsItem[]> {
  const list = [...new Set(symbols.filter(Boolean).map(s => s!.toUpperCase()))].slice(0, 60)
  if (list.length === 0) return []
  const feeds = await Promise.all(list.map(newsFeed))
  const most = perTicker ?? (list.length > 4 ? 2 : 3)
  const seen = new Set<string>()
  const items: NewsItem[] = []
  feeds.forEach((feed, i) => {
    const symbol = list[i]
    const key = nameKey(names[symbol])
    // The ticker must match in capitals; the company name in any case.
    const tickerRe = new RegExp(`\\b${escapeRe(symbol)}\\b`)
    const nameRe = key ? new RegExp(`\\b${escapeRe(key)}`, 'i') : null
    let taken = 0
    for (const n of feed) {
      if (taken >= most) break
      const text = `${n.title} ${n.summary ?? ''}`
      if (!(tickerRe.test(text) || nameRe?.test(text)) || seen.has(n.title) || TIP_SITES.test(n.source) || WHAT_IF.test(n.title)) continue
      seen.add(n.title)
      items.push({ ...n, summary: null }) // only needed for the match above
      taken++
    }
  })
  items.sort((a, b) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? ''))
  return items.slice(0, limit)
}
