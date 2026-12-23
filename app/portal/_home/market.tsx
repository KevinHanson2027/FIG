// Market-data panels of the portal home page. Each is an async Server
// Component wrapped in <Suspense>, so Yahoo latency never blocks the page.
// The numbers inside stay live in the browser (see ./live.tsx).
import { loadPortfolio } from '@/lib/holdings'
import { getHomeMarkets } from '@/lib/snapshot'
import { priceTime } from '@/lib/format'
import { LivePortfolio } from '@/components/portal/LivePortfolio'
import { HomeSnapshot, MoversCard } from './live'

export async function SnapshotPanel() {
  const [{ portfolio, seed }, markets] = await Promise.all([loadPortfolio(), getHomeMarkets()])
  return (
    <LivePortfolio seed={seed}>
      <HomeSnapshot lines={markets.lines} quotes={markets.quotes} asOf={priceTime(portfolio.quotedAt)} />
    </LivePortfolio>
  )
}

export async function MoversPanel() {
  const { seed } = await loadPortfolio()
  return (
    <LivePortfolio seed={seed}>
      <MoversCard />
    </LivePortfolio>
  )
}
