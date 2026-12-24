import { Suspense } from 'react'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ChartLine } from 'lucide-react'
import { requireMember } from '@/lib/auth'
import { PORTFOLIO_EDITORS } from '@/lib/roles'
import { createClient } from '@/lib/supabase/server'
import { getSectors, getSettings } from '@/lib/data'
import { loadClosedTrades, loadPortfolio, loadSnapshots, sameMoneyInSpy } from '@/lib/holdings'
import { withoutSale, type SoldHolding } from '@/lib/closed'
import { loadSectorMixes } from '@/lib/benchmark'
import { getHistory, getNews, getQuotes } from '@/lib/market'
import { day, priceTime, stamp, todayET } from '@/lib/format'
import { officialReturns, trackRecord, type TrackPoint } from '@/lib/track-record'
import type { FidelitySync, FundReturns, Holding } from '@/lib/types'
import { Card, Notice, PageHeader } from '@/components/portal/ui'
import { AllocationCharts, IndexComparison } from '@/components/portal/Allocation'
import { LiveHoldings } from '@/components/portal/HoldingsTable'
import { ClosedPositions } from '@/components/portal/ClosedPositions'
import { HoldingsImportButton } from '@/components/portal/HoldingsImportButton'
import { LivePortfolioHeatmap } from '@/components/portal/PortfolioHeatmap'
import { MoversCard } from '@/components/portal/MoversCard'
import { NewsFeed } from '@/components/portal/NewsFeed'
import { PerformanceCard } from '@/components/portal/PerformanceCard'
import { PortfolioSnapshot, SnapshotSkeleton } from '@/components/portal/PortfolioSnapshot'
import { AllocationBars } from '@/components/portal/SnapshotCard'
import { PortfolioTabs } from '@/components/portal/SectionTabs'
import { LivePrices } from '@/components/portal/LivePrices'
import { LivePortfolio } from '@/components/portal/LivePortfolio'

export const metadata = { title: 'Portfolio' }

/** The last Fidelity import: the file's date, whether that's over a month old, and who uploaded it when. */
function syncInfo(sync: FidelitySync | null) {
  if (!sync) return null
  const asOf = sync.as_of ?? sync.imported_at.slice(0, 10)
  const age = (Date.parse(`${todayET()}T00:00:00Z`) - Date.parse(`${asOf}T00:00:00Z`)) / 86_400_000
  return {
    label: sync.label ?? day(asOf),
    stale: age > 35,
    uploaded: `${stamp(sync.imported_at)}${sync.imported_by ? ` by ${sync.imported_by}` : ''}`,
  }
}

const TABS = ['overview', 'holdings', 'allocation', 'closed', 'heatmap'] as const
type Tab = (typeof TABS)[number]

export default async function PortfolioPage({ searchParams }: { searchParams: { tab?: string } }) {
  if (searchParams.tab === 'calendar') redirect('/portal#calendar') // it moved to the Dashboard
  const { access } = await requireMember()
  const tab: Tab = TABS.includes(searchParams.tab as Tab) ? (searchParams.tab as Tab) : 'overview'
  const [{ portfolio, seed, sync: lastSync }, sectors] = await Promise.all([loadPortfolio(), getSectors()])
  const investment = sectors.filter(s => s.kind === 'investment').map(s => s.name)
  const canImport = access.canManagePpg
  const sync = syncInfo(lastSync)
  const header = (
    <>
      <PageHeader
        title="Portfolio"
        description={
          <>
            {tab !== 'closed' && <LivePrices quotedAt={portfolio.quotedAt} asOf={priceTime(portfolio.quotedAt)} />}
            {(sync || canImport) && (
              <span className={`last-upload${sync?.stale ? ' holdings-stale' : ''}`}>
                {sync
                  ? <>Shares and cost from Fidelity, {sync.label}{sync.stale && ' (over a month old)'}. Uploaded {sync.uploaded}.</>
                  : 'No Fidelity file uploaded yet'}
              </span>
            )}
          </>
        }
        actions={access.hasPpg || canImport ? (
          <>
            {access.hasPpg && <Link href="/portal/ppg" className="ui-btn ui-btn-secondary"><ChartLine size={16} /> Advanced analytics</Link>}
            {canImport && <HoldingsImportButton sectors={investment} lastUpload={sync?.uploaded ?? null} />}
          </>
        ) : null}
      />
      <PortfolioTabs active={tab} />
    </>
  )

  if (tab === 'holdings') {
    const spy = await sameMoneyInSpy(portfolio.positions)
    return (
      <LivePortfolio seed={seed}>
        {header}
        {portfolio.missingShares > 0 && (
          <div style={{ marginBottom: 24 }}>
            <Notice tone="warn">
              <strong>{portfolio.missingShares} of {portfolio.positions.length} holdings have no share count</strong>, so values and weights are incomplete.
              {canImport ? ' Use Update from Fidelity to fill them all in at once.' : ` The ${PORTFOLIO_EDITORS} can update them from Fidelity.`}
            </Notice>
          </div>
        )}
        <LiveHoldings
          withCash
          editableSectors={access.pmSectors}
          sectorOptions={investment}
          canManageAll={access.isAdmin || access.isPpgManager}
          canImport={canImport}
          spy={spy}
        />
      </LivePortfolio>
    )
  }

  if (tab === 'allocation') {
    return (
      <LivePortfolio seed={seed}>
        {header}
        <div className="ui-stack">
          <Suspense fallback={<Loading height={520} />}><IndexSection holdings={seed.holdings} /></Suspense>
          <AllocationCharts sectors={investment} />
        </div>
      </LivePortfolio>
    )
  }

  if (tab === 'closed') {
    const supabase = await createClient()
    const [trades, { data: soldRows }] = await Promise.all([
      loadClosedTrades(),
      supabase.from('holdings').select('id, ticker, cusip, name, asset_type, shares, cost_basis, purchased_on, sold_on').eq('is_active', false)
        .order('sold_on', { ascending: false, nullsFirst: false }).limit(200),
    ])
    return (
      <>
        {header}
        {trades === null && (
          <div style={{ marginBottom: 24 }}>
            <Notice tone="warn">
              Closed positions need the latest database update.
              {canImport ? <> Run <code className="ui-code">supabase/schema.sql</code> in Supabase (SETUP.md, step 1).</> : ' A co-president has to run it.'}
            </Notice>
          </div>
        )}
        <ClosedPositions
          trades={trades ?? []}
          held={portfolio.positions.flatMap(p => [p.ticker, p.cusip]).filter((s): s is string => Boolean(s))}
          waiting={withoutSale((soldRows ?? []) as SoldHolding[], trades ?? [])}
          canManage={canImport && trades !== null}
        />
      </>
    )
  }

  if (tab === 'heatmap') {
    return (
      <LivePortfolio seed={seed}>
        {header}
        <LivePortfolioHeatmap />
      </LivePortfolio>
    )
  }

  const [snapshots, settings] = await Promise.all([loadSnapshots(), getSettings()])
  const { returns } = settings.portfolio
  const track = trackRecord(snapshots, returns)

  return (
    <LivePortfolio seed={seed}>
      {header}

      {portfolio.missingShares > 0 && canImport && (
        <div style={{ marginBottom: 24 }}>
          <Notice tone="warn">
            {portfolio.missingShares} holdings have no share count yet. Use Update from Fidelity above so values and the performance chart work.
          </Notice>
        </div>
      )}

      <Suspense fallback={<SnapshotSkeleton />}>
        <PortfolioSnapshot snapshots={track.map(p => ({ snapshot_date: p.date, total_value: p.fund, benchmark_close: p.spy }))} settings={settings.portfolio} canEdit={access.canManagePpg} />
      </Suspense>

      <div className="ui-stack">
        <div className="ui-grid ui-grid-main">
          <Suspense fallback={<Loading height={420} />}><Performance track={track} returns={returns} /></Suspense>
          <Card title="Allocation" description={portfolio.hasValues ? 'Share of total value by sector' : 'Number of holdings by sector'}
            actions={portfolio.hasValues ? <Link href="/portal/portfolio?tab=allocation" className="ui-link ui-small">See more</Link> : undefined}>
            <AllocationBars />
          </Card>
        </div>
        <div className="ui-grid ui-grid-2" style={{ alignItems: 'start' }}>
          <MoversCard />
          <Suspense fallback={<Loading height={640} />}><HoldingsNews sectors={investment} /></Suspense>
        </div>
      </div>
    </LivePortfolio>
  )
}

const Loading = ({ height }: { height: number }) => <div className="ui-skeleton" style={{ height }} />

/** The sectors come from Yahoo, so this can arrive a moment after the holdings. */
async function IndexSection({ holdings }: { holdings: Holding[] }) {
  return <IndexComparison {...await loadSectorMixes(holdings)} />
}

async function Performance({ track, returns }: { track: TrackPoint[]; returns?: FundReturns }) {
  // The fund's value includes the dividends it was paid, so the S&P 500 gets its own too. If they don't load, SPY's saved price stands in.
  const [quotes, spy] = await Promise.all([getQuotes(['SPY']), getHistory('SPY', 'max')])
  // The last close on or before a day, so a holiday keeps the day before's.
  const spyOn = (day: string) => {
    let lo = 0, hi = spy?.dates.length ?? 0
    while (lo < hi) { const mid = (lo + hi) >> 1; if (spy!.dates[mid] <= day) lo = mid + 1; else hi = mid }
    return lo > 0 ? spy!.closes[lo - 1] : null
  }
  const history = spy ? track.map(p => ({ ...p, spy: spyOn(p.date) })) : track
  return <PerformanceCard history={history} quotes={quotes} dividends={spy !== null} official={officialReturns(returns, spyOn)} />
}

/** Headlines about every stock FIG owns, with a button for each sector. */
async function HoldingsNews({ sectors }: { sectors: string[] }) {
  const { portfolio } = await loadPortfolio()
  const held = portfolio.positions.filter(p => p.ticker).map(p => ({ symbol: p.ticker!.trim().toUpperCase(), name: p.name, sector: p.sector ?? '' }))
  const sectorOf = new Map(held.map(h => [h.symbol, h.sector]))
  const items = await getNews(held.map(h => h.symbol), 120, Object.fromEntries(held.map(h => [h.symbol, h.name])), 3)
  return (
    <NewsFeed title="Holdings news" topics={sectors.map(s => ({ id: s, label: s }))} empty="No recent headlines about these holdings" first={6}
      items={items.map(n => ({ ...n, tags: [sectorOf.get(n.symbol ?? '') ?? ''] }))} />
  )
}
