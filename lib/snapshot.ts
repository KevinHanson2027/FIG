import 'server-only'
// The market and economy panel on Portfolio → Overview. The fund KPIs
// themselves are worked out in lib/kpis.ts, so the browser can keep them live.
import { getHistory, getQuotes } from '@/lib/market'
import { getEconomy, type Indicator } from '@/lib/economy'
import { todayET } from '@/lib/format'
import type { Quote } from '@/lib/types'

export type MarketLine = { symbol: string; label: string; price: number | null; change: number | null; changePct: number | null; unit: 'index' | 'yield' | 'usd' | 'plain' }

const WALL_ST: [string, string][] = [['^GSPC', 'S&P 500'], ['^DJI', 'Dow 30'], ['^IXIC', 'Nasdaq'], ['^RUT', 'Russell 2000']]
const HARD_ASSETS: [string, string, MarketLine['unit']][] = [
  ['^TNX', '10-yr Treasury', 'yield'], ['DX-Y.NYB', 'US dollar index', 'plain'], ['GC=F', 'Gold', 'usd'],
  ['SI=F', 'Silver', 'usd'], ['BTC-USD', 'Bitcoin', 'usd'], ['CL=F', 'Oil (WTI)', 'usd'],
]

/** The market strip on the portal home page: the indices plus the rates and
 *  assets people check most. Quotes only, so it loads fast. */
const HOME_ASSETS: [string, string, MarketLine['unit']][] = [
  ['^TNX', '10-yr Treasury', 'yield'], ['GC=F', 'Gold', 'usd'], ['CL=F', 'Oil (WTI)', 'usd'], ['BTC-USD', 'Bitcoin', 'usd'],
]

function toLine(quotes: Record<string, Quote>, symbol: string, label: string, unit: MarketLine['unit']): MarketLine {
  const q = quotes[symbol.toUpperCase()]
  return { symbol, label, price: q?.price ?? null, change: q?.change ?? null, changePct: q?.changePct ?? null, unit }
}

export async function getHomeMarkets(): Promise<{ lines: MarketLine[]; quotes: Record<string, Quote> }> {
  const spec: [string, string, MarketLine['unit']][] = [...WALL_ST.map(([s, l]): [string, string, MarketLine['unit']] => [s, l, 'index']), ...HOME_ASSETS]
  const quotes = await getQuotes(spec.map(s => s[0]))
  return { lines: spec.map(([s, l, u]) => toLine(quotes, s, l, u)), quotes }
}

export type MarketSnapshot = {
  wallSt: MarketLine[]
  assets: MarketLine[]
  economy: Indicator[]
  /** The quotes behind the lines, so the browser can keep them live. */
  quotes: Record<string, Quote>
  spxNow: number | null
  spxYearStart: number | null
}

/** Market lines and economic indicators. External sources; each can fail alone. */
export async function getMarketSnapshot(): Promise<MarketSnapshot> {
  const year = Number(todayET().slice(0, 4))
  const [quotes, economy, spx] = await Promise.all([
    getQuotes([...WALL_ST.map(s => s[0]), ...HARD_ASSETS.map(s => s[0])]),
    getEconomy(),
    getHistory('^GSPC', '1y', true),
  ])
  const line = (symbol: string, label: string, unit: MarketLine['unit']) => toLine(quotes, symbol, label, unit)
  let spxYearStart: number | null = null
  if (spx) for (let i = spx.dates.length - 1; i >= 0; i--) if (spx.dates[i] <= `${year - 1}-12-31`) { spxYearStart = spx.closes[i]; break }
  return {
    wallSt: WALL_ST.map(([s, l]) => line(s, l, 'index')),
    assets: HARD_ASSETS.map(([s, l, u]) => line(s, l, u)),
    economy,
    quotes,
    spxNow: quotes['^GSPC']?.price ?? (spx ? spx.closes[spx.closes.length - 1] : null),
    spxYearStart,
  }
}
