// What the Dashboard's Markets card lists, and how each kind of price is
// written. Plain data, shared by the server and the browser.

/** How a price is written: an index level, a yield in percent, dollars, cents,
 *  an exchange rate, or a bare number. */
export type Unit = 'index' | 'yield' | 'usd' | 'cents' | 'fx' | 'plain'

export type MarketItem = {
  symbol: string
  label: string
  /** A few words under the name: the ticker, or what it is. */
  note?: string
  unit: Unit
}

export type MarketGroup = { id: string; label: string; items: MarketItem[] }

const item = (symbol: string, label: string, unit: Unit, note?: string): MarketItem => ({ symbol, label, unit, note })

export const MARKET_GROUPS: MarketGroup[] = [
  {
    id: 'overview', label: 'Overview', items: [
      item('^GSPC', 'S&P 500', 'index', '500 large US companies'),
      item('^IXIC', 'Nasdaq', 'index', 'US stocks, mostly tech'),
      item('^DJI', 'Dow 30', 'index', '30 large US companies'),
      item('^RUT', 'Russell 2000', 'index', 'Small US companies'),
      item('^VIX', 'VIX', 'plain', 'How jumpy the market is'),
      item('^TNX', '10-yr Treasury', 'yield', 'Yield'),
      item('GC=F', 'Gold', 'usd', 'Per ounce'),
      item('CL=F', 'Oil (WTI)', 'usd', 'Per barrel'),
      item('BTC-USD', 'Bitcoin', 'usd', 'BTC'),
    ],
  },
  {
    id: 'sectors', label: 'Sectors', items: [
      item('XLK', 'Technology', 'usd', 'XLK'),
      item('XLF', 'Financials', 'usd', 'XLF'),
      item('XLV', 'Health care', 'usd', 'XLV'),
      item('XLY', 'Consumer discretionary', 'usd', 'XLY'),
      item('XLP', 'Consumer staples', 'usd', 'XLP'),
      item('XLC', 'Communication', 'usd', 'XLC'),
      item('XLI', 'Industrials', 'usd', 'XLI'),
      item('XLE', 'Energy', 'usd', 'XLE'),
      item('XLU', 'Utilities', 'usd', 'XLU'),
      item('XLB', 'Materials', 'usd', 'XLB'),
      item('XLRE', 'Real estate', 'usd', 'XLRE'),
    ],
  },
  {
    id: 'rates', label: 'Rates & bonds', items: [
      item('^IRX', '3-month Treasury', 'yield', 'Yield'),
      item('^FVX', '5-yr Treasury', 'yield', 'Yield'),
      item('^TNX', '10-yr Treasury', 'yield', 'Yield'),
      item('^TYX', '30-yr Treasury', 'yield', 'Yield'),
      item('AGG', 'US bond market', 'usd', 'AGG'),
      item('TLT', 'Long-term Treasuries', 'usd', 'TLT'),
      item('LQD', 'Corporate bonds', 'usd', 'LQD'),
      item('HYG', 'High-yield bonds', 'usd', 'HYG'),
    ],
  },
  {
    id: 'commodities', label: 'Commodities', items: [
      item('GC=F', 'Gold', 'usd', 'Per ounce'),
      item('SI=F', 'Silver', 'usd', 'Per ounce'),
      item('HG=F', 'Copper', 'usd', 'Per pound'),
      item('CL=F', 'Oil (WTI)', 'usd', 'Per barrel'),
      item('BZ=F', 'Oil (Brent)', 'usd', 'Per barrel'),
      item('NG=F', 'Natural gas', 'usd', 'Per million BTU'),
      item('ZC=F', 'Corn', 'cents', 'Per bushel'),
      item('ZW=F', 'Wheat', 'cents', 'Per bushel'),
    ],
  },
  {
    id: 'world', label: 'World', items: [
      item('^STOXX50E', 'Euro Stoxx 50', 'index', 'Europe'),
      item('^FTSE', 'FTSE 100', 'index', 'United Kingdom'),
      item('^GDAXI', 'DAX', 'index', 'Germany'),
      item('^N225', 'Nikkei 225', 'index', 'Japan'),
      item('^HSI', 'Hang Seng', 'index', 'Hong Kong'),
      item('000001.SS', 'Shanghai Composite', 'index', 'China'),
      item('^BSESN', 'Sensex', 'index', 'India'),
      item('DX-Y.NYB', 'US dollar index', 'plain', 'Against major currencies'),
      item('EURUSD=X', 'Euro', 'fx', 'US dollars per euro'),
      item('JPY=X', 'Japanese yen', 'fx', 'Yen per US dollar'),
    ],
  },
]

const KNOWN = new Map(MARKET_GROUPS.flatMap(g => g.items).map(i => [i.symbol, i]))

/** Indexes from the US. Yahoo's previous close can be days old for the others (lib/market.ts). */
const US_INDEXES = new Set(['^GSPC', '^SPX', '^DJI', '^IXIC', '^NDX', '^RUT', '^VIX', '^IRX', '^FVX', '^TNX', '^TYX'])
export const isForeign = (symbol: string) => (symbol.startsWith('^') && !US_INDEXES.has(symbol)) || /^\d+\.[A-Z]{2}$/.test(symbol)

/** Whether a symbol's last trade says anything about the US stock market being
 *  open. Futures, currencies, crypto, foreign markets and bond yields keep other hours. */
export const keepsStockHours = (symbol: string) =>
  symbol.startsWith('^') ? symbol === '^GSPC' || symbol === '^DJI' : !/=|-USD$|\.[A-Z]{2,3}$/.test(symbol)

/** Symbols the site accepts anywhere it looks up a price. */
export const isSymbol = (s: string) => /^[A-Z0-9.\-^=]{1,12}$/.test(s)

/** One of the listed markets, or any other symbol described from its ticker. */
export function marketItem(symbol: string, name?: string | null): MarketItem {
  const s = symbol.trim().toUpperCase()
  const known = KNOWN.get(s)
  if (known) return known
  const unit: Unit = s.startsWith('^') ? 'index' : s.endsWith('=X') ? 'fx' : 'usd'
  return { symbol: s, label: s.replace(/^\^/, ''), note: name ?? undefined, unit }
}

export const isKnownMarket = (symbol: string) => KNOWN.has(symbol.toUpperCase())

/** What a price can be compared with on a chart. */
export const BENCHMARKS: { symbol: string; label: string }[] = [
  { symbol: '^GSPC', label: 'S&P 500' },
  { symbol: '^IXIC', label: 'Nasdaq' },
  { symbol: '^DJI', label: 'Dow 30' },
  { symbol: '^RUT', label: 'Russell 2000' },
  { symbol: 'GC=F', label: 'Gold' },
  { symbol: 'AGG', label: 'US bond market' },
]

const two = { minimumFractionDigits: 2, maximumFractionDigits: 2 }

export function showPrice(v: number | null | undefined, unit: Unit) {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—'
  if (unit === 'yield') return `${v.toFixed(2)}%`
  if (unit === 'usd') return `$${v.toLocaleString('en-US', two)}`
  if (unit === 'cents') return `${v.toLocaleString('en-US', two)}¢`
  if (unit === 'fx') return v.toLocaleString('en-US', v < 20 ? { minimumFractionDigits: 4, maximumFractionDigits: 4 } : two)
  return v.toLocaleString('en-US', two)
}

/** A signed change as text: percent, or basis points for a yield. */
export function showChange(from: number | null | undefined, to: number | null | undefined, unit: Unit) {
  if (from === null || from === undefined || to === null || to === undefined || !Number.isFinite(from) || !Number.isFinite(to)) return null
  const diff = to - from
  if (unit === 'yield') {
    const points = Math.abs(diff)
    const text = points >= 1 ? `${points.toFixed(2)} pts` : `${(points * 100).toFixed(1)} bp`
    return { value: diff, text: `${sign(diff)}${text}` }
  }
  if (!from) return null
  const pct = diff / from
  return { value: pct, text: `${sign(pct)}${Math.abs(pct * 100).toFixed(2)}%` }
}

const sign = (v: number) => (v > 0 ? '+' : v < 0 ? '−' : '')
