import 'server-only'
import { cache } from 'react'
import { createClient } from '@/lib/supabase/server'
import { getHistory, getQuotes, type HistoryRange } from '@/lib/market'
import { getSettings } from '@/lib/data'
import { day, stamp, todayET } from '@/lib/format'
import { buildPortfolio, type PortfolioSeed, type Position, type SpyReturns } from '@/lib/portfolio'
import type { ClosedTrade, FidelitySync, Holding, Snapshot } from '@/lib/types'

/** Active holdings priced with live quotes, plus cash from settings. Cached per request.
 *  `seed` goes to <LivePortfolio>, which keeps the numbers live in the browser. */
export const loadPortfolio = cache(async () => {
  const supabase = await createClient()
  const [{ data }, settings] = await Promise.all([
    supabase.from('holdings').select('*').eq('is_active', true).order('ticker'),
    getSettings(),
  ])
  const holdings = (data ?? []) as Holding[]
  const quotes = await getQuotes(holdings.map(h => h.ticker))
  const sync = settings.portfolio.fidelity ?? null
  const cash = settings.portfolio.cash
  const options = { today: todayET(), fallbackPrices: sync?.prices, purchases: settings.portfolio.purchases }
  const seed: PortfolioSeed = { holdings, quotes, cash, options }
  return {
    holdings,
    quotes,
    portfolio: buildPortfolio(holdings, quotes, cash, options),
    sync,
    seed,
  }
})

/** The fund's value at the end of every saved day, oldest first. */
export async function loadSnapshots(): Promise<Snapshot[]> {
  const supabase = await createClient()
  const out: Snapshot[] = []
  const page = 1000 // the most rows Supabase returns at once
  for (;;) {
    const { data, error } = await supabase.from('portfolio_snapshots').select('snapshot_date, total_value, benchmark_close')
      .order('snapshot_date').range(out.length, out.length + page - 1)
    if (error) throw new Error(error.message)
    out.push(...(data as Snapshot[]))
    if (data.length < page) return out
  }
}

/** Every recorded sale, newest first. Null until schema v8 has run (there's no table to read yet). */
export async function loadClosedTrades(): Promise<ClosedTrade[] | null> {
  const supabase = await createClient()
  const out: ClosedTrade[] = []
  const page = 1000 // the most rows Supabase returns at once
  for (;;) {
    const { data, error } = await supabase.from('closed_trades')
      .select('id, symbol, name, asset_type, acquired_on, sold_on, shares, cost, proceeds, updated_at')
      .order('sold_on', { ascending: false }).order('id').range(out.length, out.length + page - 1)
    if (error) {
      if (/closed_trades/.test(error.message) && /does not exist|schema cache/i.test(error.message)) return null
      throw new Error(error.message)
    }
    for (const t of data as ClosedTrade[]) {
      out.push({ ...t, shares: t.shares === null ? null : Number(t.shares), cost: t.cost === null ? null : Number(t.cost), proceeds: Number(t.proceeds) })
    }
    if (data.length < page) return out
  }
}

/** What the same money would have returned in the S&P 500 (price only, like the
 *  holdings' gains), put in on the same days FIG bought each stock or fund.
 *  Keyed by holding id. Holdings whose purchases aren't all known are measured
 *  from the first date. Bonds are left out: most of their return is coupons, so
 *  a price-only comparison misleads. */
export async function sameMoneyInSpy(positions: Position[]): Promise<SpyReturns | null> {
  const dated = positions.filter(p => p.ticker && (p.buys || p.purchased_on))
    .map(p => ({ id: p.id, buys: p.buys ?? [{ date: p.purchased_on!, cost: 1 }] }))
  if (dated.length === 0) return null
  const earliest = dated.map(p => p.buys[0].date).sort()[0]
  const years = (Date.now() - Date.parse(`${earliest}T00:00:00Z`)) / (365.25 * 86_400_000)
  const range: HistoryRange = years < 0.9 ? '1y' : years < 1.9 ? '2y' : years < 4.9 ? '5y' : years < 9.9 ? '10y' : 'max'
  const [spy, quotes] = await Promise.all([getHistory('SPY', range, true), getQuotes(['SPY'])])
  if (!spy || spy.closes.length < 2) return null
  const price = quotes.SPY?.price ?? spy.closes[spy.closes.length - 1]
  const returns: Record<string, number> = {}
  for (const p of dated) {
    let cost = 0
    let worth = 0
    for (const b of p.buys) {
      const i = spy.dates.findIndex(d => d >= b.date)
      cost += b.cost
      worth += b.cost * (i >= 0 ? price / spy.closes[i] : 1) // bought after the last close: no move yet
    }
    // Nothing to compare on the day of a first purchase.
    if (cost > 0 && p.buys[0].date < spy.dates[spy.dates.length - 1]) returns[p.id] = worth / cost - 1
  }
  return { returns, price, quotes }
}

/** The last Fidelity import: the file's date, whether that's over a month old, and who uploaded it when. */
export function syncInfo(sync: FidelitySync | null) {
  if (!sync) return null
  const asOf = sync.as_of ?? sync.imported_at.slice(0, 10)
  const age = (Date.parse(`${todayET()}T00:00:00Z`) - Date.parse(`${asOf}T00:00:00Z`)) / 86_400_000
  return {
    label: sync.label ?? day(asOf),
    stale: age > 35,
    uploaded: `${stamp(sync.imported_at)}${sync.imported_by ? ` by ${sync.imported_by}` : ''}`,
  }
}
