// Portfolio → Overview: the KPIs FIG follows. This Server Component loads the
// market and economy data and the bases for 1M and YTD; SnapshotCard shows
// them and keeps every number live in the browser. Wrap it in <Suspense>,
// inside <LivePortfolio>.
import { todayET } from '@/lib/format'
import { kpiBases } from '@/lib/kpis'
import { getMarketSnapshot } from '@/lib/snapshot'
import type { PortfolioSettings, Snapshot } from '@/lib/types'
import { SnapshotCard } from './SnapshotCard'

export async function PortfolioSnapshot({ snapshots, settings, canEdit }: {
  snapshots: Snapshot[]
  settings: PortfolioSettings
  canEdit: boolean
}) {
  const market = await getMarketSnapshot()
  const today = todayET()
  return (
    <SnapshotCard
      market={market}
      bases={kpiBases(snapshots, settings, today, market.spxYearStart)}
      canEdit={canEdit}
      year={Number(today.slice(0, 4))}
    />
  )
}

export function SnapshotSkeleton() {
  return <div className="ui-skeleton" style={{ height: 300, marginBottom: 20, borderRadius: 12 }} />
}
