// Market-data sections of the portal home page. Each is an async Server
// Component wrapped in <Suspense>, so Yahoo latency never blocks the page.
// The portfolio numbers inside stay live in the browser (see ./live.tsx).
import { Newspaper } from 'lucide-react'
import { loadPortfolio } from '@/lib/holdings'
import { getNews, getQuotes } from '@/lib/market'
import { getSectors } from '@/lib/data'
import { priceTime } from '@/lib/format'
import { Card } from '@/components/portal/ui'
import { NewsList } from '@/components/portal/NewsList'
import { LivePortfolio } from '@/components/portal/LivePortfolio'
import { HomeTiles, SectorHoldingsCard } from './live'

export function StatSkeleton() {
  return <div className="ui-skeleton" style={{ height: 108 }} />
}

export async function MarketTiles({ sector }: { sector: string }) {
  const [{ portfolio, seed }, sectors] = await Promise.all([loadPortfolio(), getSectors()])
  const benchmark = sectors.find(s => s.name === sector)?.benchmark ?? 'SPY'
  const quotes = await getQuotes([benchmark])
  return (
    <LivePortfolio seed={seed}>
      <HomeTiles sector={sector} benchmark={benchmark} quotes={quotes} asOf={priceTime(portfolio.quotedAt)} />
    </LivePortfolio>
  )
}

export async function SectorHoldings({ sector }: { sector: string }) {
  const { seed } = await loadPortfolio()
  return (
    <LivePortfolio seed={seed}>
      <SectorHoldingsCard sector={sector} />
    </LivePortfolio>
  )
}

export async function SectorNews({ sector }: { sector: string }) {
  const [{ portfolio }, sectors] = await Promise.all([loadPortfolio(), getSectors()])
  const mine = portfolio.positions.filter(p => p.sector === sector && p.ticker)
  const benchmark = sectors.find(s => s.name === sector)?.benchmark
  const symbols = mine.length
    ? [...mine.map(p => p.ticker), benchmark]
    : [...portfolio.positions].sort((a, b) => (b.value ?? 0) - (a.value ?? 0)).filter(p => p.ticker).slice(0, 10).map(p => p.ticker)
  const news = await getNews(symbols, 6)

  return (
    <Card title={<><Newspaper size={18} /> {mine.length ? `${sector} news` : 'Portfolio news'}</>} tight>
      <NewsList items={news} empty="No recent headlines for these holdings." />
    </Card>
  )
}
