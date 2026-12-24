// The Sector Workspace's cards. Like the Dashboard's, each is an async Server
// Component wrapped in <Suspense>, so a slow source never holds up the page.
import { getSettings } from '@/lib/data'
import { calendarWindow, getCalendar } from '@/lib/calendar'
import { todayET } from '@/lib/format'
import { loadPortfolio, sameMoneyInSpy } from '@/lib/holdings'
import { getChart, getNews, getQuotes } from '@/lib/market'
import { getMarketNews } from '@/lib/news'
import { CalendarBoard } from '@/components/portal/CalendarBoard'
import { NewsFeed } from '@/components/portal/NewsFeed'
import { SectorStocks } from './SectorStocks'

/** The sector's positions, largest first (the order the list opens in). */
async function positionsIn(sector: string) {
  const { portfolio } = await loadPortfolio()
  return portfolio.positions.filter(p => p.sector === sector).sort((a, b) => (b.value ?? 0) - (a.value ?? 0))
}

const tickersOf = (positions: { ticker: string | null }[]) => [...new Set(positions.map(p => p.ticker?.trim().toUpperCase()).filter((t): t is string => Boolean(t)))]

export async function Stocks({ sector, benchmark, canEdit, canManageAll, sectorOptions }: {
  sector: string
  benchmark: string | null
  canEdit: boolean
  canManageAll: boolean
  sectorOptions: string[]
}) {
  const [{ quotes }, positions] = await Promise.all([loadPortfolio(), positionsIn(sector)])
  const first = positions[0]
  const since = first?.buys?.[0].date ?? first?.purchased_on ?? null
  const [spy, chart, index] = await Promise.all([
    sameMoneyInSpy(positions),
    first?.ticker ? getChart(first.ticker.toUpperCase(), since ? 'held' : '1y', since) : null,
    getQuotes([benchmark]),
  ])
  const own = Object.fromEntries(tickersOf(positions).filter(t => quotes[t]).map(t => [t, quotes[t]]))
  return (
    <SectorStocks
      key={sector} sector={sector} quotes={{ ...own, ...index }} chart={chart} spy={spy}
      benchmark={benchmark ? { symbol: benchmark, label: `${sector} (${benchmark})` } : null}
      canEdit={canEdit} canManageAll={canManageAll} sectorOptions={sectorOptions}
    />
  )
}

/** Headlines about the sector's own stocks, with a button for each stock. */
export async function News({ sector }: { sector: string }) {
  const positions = await positionsIn(sector)
  const tickers = tickersOf(positions)
  if (tickers.length === 0) {
    // Bonds have no headlines of their own: interest rates are what moves them.
    const items = (await getMarketNews()).filter(n => n.tags.includes('fed') || n.tags.includes('economy'))
    return <NewsFeed key={sector} title={`${sector} news`} items={items} topics={[{ id: 'fed', label: 'The Fed' }, { id: 'economy', label: 'Economy' }]} />
  }
  const names = Object.fromEntries(positions.filter(p => p.ticker).map(p => [p.ticker!.toUpperCase(), p.name]))
  const items = await getNews(tickers, 60, names, tickers.length > 4 ? 6 : 10)
  return (
    <NewsFeed key={sector} title={`${sector} news`} topics={tickers.map(t => ({ id: t, label: t }))}
      items={items.map(n => ({ ...n, tags: n.symbol ? [n.symbol] : [] }))} empty="No recent headlines about these stocks" />
  )
}

export async function Calendar({ sector }: { sector: string }) {
  const [positions, settings] = await Promise.all([positionsIn(sector), getSettings()])
  const today = todayET()
  const { from, to } = calendarWindow(today)
  const events = await getCalendar({ from, to, tickers: tickersOf(positions), notes: settings.portfolio.events ?? [], sector })
  return (
    <CalendarBoard key={sector} events={events} from={from} to={to} today={today}
      description={`${positions.some(p => p.ticker) ? `Earnings for ${sector} holdings, ` : ''}${sector} meetings, Fed decisions, economic releases and FIG dates.`} />
  )
}
