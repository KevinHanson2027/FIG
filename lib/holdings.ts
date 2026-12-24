import 'server-only'
import { cache } from 'react'
import { createClient } from '@/lib/supabase/server'
import { getHistory, getQuotes, type HistoryRange } from '@/lib/market'
import { getSettings } from '@/lib/data'
import { todayET } from '@/lib/format'
import { buildPortfolio, type PortfolioSeed, type Position } from '@/lib/portfolio'
import type { ClosedTrade, Holding } from '@/lib/types'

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
  const options = { today: todayET(), fallbackPrices: sync?.prices }
  const seed: PortfolioSeed = { holdings, quotes, cash, options }
  return {
    holdings,
    quotes,
    portfolio: buildPortfolio(holdings, quotes, cash, options),
    sync,
    seed,
  }
})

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

/** How the S&P 500 (price only, like the holdings' gains) has moved since each
 *  stock or fund was first bought. Keyed by holding id. Bonds are left out:
 *  most of their return is coupons, so a price-only comparison misleads. */
export async function sinceFirstBuy(positions: Position[]): Promise<Record<string, number>> {
  const dated = positions.filter(p => p.purchased_on && p.ticker)
  if (dated.length === 0) return {}
  const earliest = dated.map(p => p.purchased_on!).sort()[0]
  const years = (Date.now() - Date.parse(`${earliest}T00:00:00Z`)) / (365.25 * 86_400_000)
  const range: HistoryRange = years < 0.9 ? '1y' : years < 1.9 ? '2y' : years < 4.9 ? '5y' : years < 9.9 ? '10y' : 'max'
  const spy = await getHistory('SPY', range, true)
  if (!spy || spy.closes.length < 2) return {}
  const last = spy.closes[spy.closes.length - 1]
  const out: Record<string, number> = {}
  for (const p of dated) {
    const i = spy.dates.findIndex(d => d >= p.purchased_on!)
    if (i >= 0 && i < spy.dates.length - 1) out[p.id] = last / spy.closes[i] - 1
  }
  return out
}
