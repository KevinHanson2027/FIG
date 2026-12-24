// The Dashboard's cards. Each one is an async Server Component wrapped in
// <Suspense>, so a slow source never holds up the page. Prices inside them stay
// live in the browser.
import { cache } from 'react'
import { getSettings } from '@/lib/data'
import { calendarWindow, getCalendar } from '@/lib/calendar'
import { getEconomyTable } from '@/lib/economy'
import { priceTime, todayET } from '@/lib/format'
import { loadPortfolio } from '@/lib/holdings'
import { getChart, getQuotes } from '@/lib/market'
import { MARKET_GROUPS, keepsStockHours } from '@/lib/markets'
import { getMarketNews, type NewsTopic } from '@/lib/news'
import { CalendarBoard } from '@/components/portal/CalendarBoard'
import { LivePortfolio } from '@/components/portal/LivePortfolio'
import { LivePrices } from '@/components/portal/LivePrices'
import { NewsFeed } from '@/components/portal/NewsFeed'
import { EconomyCard } from './EconomyCard'
import { FundLink } from './FundLink'
import { MarketBoard } from './MarketBoard'

const loadMarkets = cache(() => getQuotes([...new Set(MARKET_GROUPS.flatMap(g => g.items.map(i => i.symbol)))]))

/** "Live · 2:31:07 PM ET", under the greeting. */
export async function PriceStatus() {
  const quotes = await loadMarkets()
  const newest = Math.max(0, ...Object.values(quotes).filter(q => keepsStockHours(q.symbol)).map(q => q.time ?? 0)) || null
  return <LivePrices quotedAt={newest} asOf={priceTime(newest)} />
}

/** What the fund is worth and how it's doing today, linking to Portfolio. */
export async function Fund() {
  const { portfolio, seed } = await loadPortfolio()
  return portfolio.hasValues ? <LivePortfolio seed={seed}><FundLink /></LivePortfolio> : null
}

export async function Markets() {
  const [quotes, chart] = await Promise.all([loadMarkets(), getChart(MARKET_GROUPS[0].items[0].symbol, '1d', null)])
  return <MarketBoard quotes={quotes} chart={chart} />
}

const TOPICS: { id: NewsTopic; label: string }[] = [
  { id: 'markets', label: 'Markets' },
  { id: 'economy', label: 'Economy' },
  { id: 'fed', label: 'The Fed' },
  { id: 'earnings', label: 'Earnings' },
]

export async function News() {
  return <NewsFeed title="Market news" items={await getMarketNews()} topics={TOPICS} first={8} />
}

export async function Economy() {
  return <EconomyCard rows={await getEconomyTable()} />
}

export async function Calendar({ canEdit }: { canEdit: boolean }) {
  const [{ holdings }, settings] = await Promise.all([loadPortfolio(), getSettings()])
  const today = todayET()
  const { from, to } = calendarWindow(today)
  const notes = settings.portfolio.events ?? []
  const watch = settings.portfolio.watch ?? []
  const tickers = [...new Set([...holdings.map(h => h.ticker?.trim().toUpperCase()), ...watch])].filter((t): t is string => Boolean(t))
  const events = await getCalendar({ from, to, tickers, notes })
  return (
    <CalendarBoard
      events={events} from={from} to={to} today={today}
      description="Earnings for every FIG holding, Fed meetings, economic releases, market holidays and FIG dates."
      edit={canEdit ? { notes: notes.filter(n => n.date >= from), watch } : undefined}
    />
  )
}
