import { Suspense } from 'react'
import Link from 'next/link'
import { ChartLine, Newspaper, PieChart } from 'lucide-react'
import { requireMember } from '@/lib/auth'
import { PORTFOLIO_EDITORS } from '@/lib/roles'
import { createClient } from '@/lib/supabase/server'
import { getSectors, getSettings } from '@/lib/data'
import { loadClosedTrades, loadPortfolio, sinceFirstBuy } from '@/lib/holdings'
import { withoutSale, type SoldHolding } from '@/lib/closed'
import { loadDow } from '@/lib/dow'
import { getCalendar } from '@/lib/calendar'
import { day, priceTime, stamp, todayET } from '@/lib/format'
import type { FidelitySync, Holding, Snapshot } from '@/lib/types'
import { Card, EmptyState, Notice, PageHeader } from '@/components/portal/ui'
import { LineChart } from '@/components/portal/charts'
import { VIZ } from '@/lib/viz'
import { AllocationCharts, DowComparison } from '@/components/portal/Allocation'
import { LiveHoldings } from '@/components/portal/HoldingsTable'
import { ClosedPositions } from '@/components/portal/ClosedPositions'
import { HoldingsImportButton } from '@/components/portal/HoldingsImportButton'
import { LivePortfolioHeatmap } from '@/components/portal/PortfolioHeatmap'
import { PortfolioCalendar, monthGrid } from '@/components/portal/PortfolioCalendar'
import { PortfolioSnapshot, SnapshotSkeleton } from '@/components/portal/PortfolioSnapshot'
import { AllocationBars } from '@/components/portal/SnapshotCard'
import { ALL_SECTORS, PortfolioNews, newsOptions } from '@/components/portal/PortfolioNews'
import { SelectNav } from '@/components/portal/SelectNav'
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

const TABS = ['overview', 'holdings', 'allocation', 'closed', 'heatmap', 'calendar'] as const
type Tab = (typeof TABS)[number]
const DAY = 86_400_000

export default async function PortfolioPage({ searchParams }: { searchParams: { news?: string; tab?: string; month?: string } }) {
  const { member, access } = await requireMember()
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
            {sync ? `Shares and cost basis from Fidelity, ${sync.label}.` : "FIG's holdings with live prices."}
            {tab !== 'calendar' && tab !== 'closed' && <>{' '}<LivePrices quotedAt={portfolio.quotedAt} asOf={priceTime(portfolio.quotedAt)} /></>}
            {(sync || canImport) && (
              <span className={`last-upload${sync?.stale ? ' holdings-stale' : ''}`}>
                {sync ? `Last Fidelity upload: ${sync.uploaded}` : 'No Fidelity file uploaded yet'}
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
    const spySince = await sinceFirstBuy(portfolio.positions)
    return (
      <LivePortfolio seed={seed}>
        {header}
        {portfolio.missingShares > 0 && (
          <div style={{ marginBottom: 20 }}>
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
          sync={sync}
          canImport={canImport}
          spySince={spySince}
        />
      </LivePortfolio>
    )
  }

  if (tab === 'allocation') {
    return (
      <LivePortfolio seed={seed}>
        {header}
        <div className="ui-stack">
          <AllocationCharts sectors={investment} />
          <Suspense fallback={<div className="ui-skeleton" style={{ height: 480, borderRadius: 8 }} />}>
            <DowSection holdings={seed.holdings} sectors={investment} />
          </Suspense>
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

  if (tab === 'calendar') {
    const today = todayET()
    const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(searchParams.month ?? '') ? searchParams.month! : today.slice(0, 7)
    const grid = monthGrid(month)
    const horizon = new Date(Date.parse(`${today}T00:00:00Z`) + 21 * DAY).toISOString().slice(0, 10)
    const settings = await getSettings()
    const notes = settings.portfolio.events ?? []
    const watch = settings.portfolio.watch ?? []
    const events = await getCalendar({
      from: grid.start < today ? grid.start : today,
      to: grid.end > horizon ? grid.end : horizon,
      tickers: [...portfolio.positions.map(p => p.ticker).filter((t): t is string => Boolean(t)), ...watch],
      notes,
    })
    return (
      <>
        {header}
        <PortfolioCalendar month={month} events={events} today={today} canEdit={access.canManagePpg} notes={notes} watch={watch} />
      </>
    )
  }

  const supabase = await createClient()
  const [{ data: snapshotRows }, settings] = await Promise.all([
    supabase.from('portfolio_snapshots').select('*').order('snapshot_date'),
    getSettings(),
  ])
  const snapshots = (snapshotRows ?? []) as Snapshot[]
  const newsSector = searchParams.news && investment.includes(searchParams.news) ? searchParams.news
    : searchParams.news === ALL_SECTORS ? ALL_SECTORS
    : investment.includes(member.sector) ? member.sector : ALL_SECTORS

  return (
    <LivePortfolio seed={seed}>
      {header}

      {portfolio.missingShares > 0 && canImport && (
        <div style={{ marginBottom: 20 }}>
          <Notice tone="warn">
            {portfolio.missingShares} holdings have no share count yet. Use Update from Fidelity above so values and the performance chart work.
          </Notice>
        </div>
      )}

      <Suspense fallback={<SnapshotSkeleton />}>
        <PortfolioSnapshot snapshots={snapshots} settings={settings.portfolio} canEdit={access.canManagePpg} />
      </Suspense>

      <div className="ui-grid ui-grid-main" style={{ marginBottom: 20 }}>
        <Card title={<><ChartLine size={18} /> Performance</>} description={snapshots.length >= 2 ? 'Daily portfolio value vs. the S&P 500, both indexed to 100.' : undefined}>
          {snapshots.length >= 2 ? (
            <>
              <LineChart
                label="FIG portfolio value versus S&P 500, indexed to 100"
                dates={snapshots.map(s => s.snapshot_date)}
                series={[
                  { name: 'S&P 500 (SPY)', color: VIZ.context, values: indexSeries(snapshots.map(s => s.benchmark_close)) },
                  { name: 'FIG portfolio', color: VIZ.series, emphasis: true, values: indexSeries(snapshots.map(s => s.total_value)) },
                ]}
              />
              <p className="ui-hint" style={{ marginTop: 8 }}>Recorded every weekday evening, so donations in or out show up as moves.</p>
            </>
          ) : (
            <EmptyState icon={<ChartLine size={20} />} title="Performance history is building">
              FIG&apos;s total value is recorded every weekday evening{portfolio.hasValues ? '' : ' once share counts are entered'}. The chart appears after a couple of days.
            </EmptyState>
          )}
        </Card>
        <Card title={<><PieChart size={18} /> Allocation</>} description={portfolio.hasValues ? 'Share of total value by sector' : 'Number of holdings by sector'}
          actions={portfolio.hasValues ? <Link href="/portal/portfolio?tab=allocation" className="ui-link ui-small">See more</Link> : undefined}>
          <AllocationBars />
        </Card>
      </div>

      <Card
        title={<><Newspaper size={18} /> News</>}
        actions={<SelectNav param="news" value={newsSector} label="News for sector" options={newsOptions(investment)} />}
        tight
      >
        <Suspense key={newsSector} fallback={<div className="ui-skeleton" style={{ height: 240, margin: 20 }} />}>
          <PortfolioNews sector={newsSector} />
        </Suspense>
      </Card>
    </LivePortfolio>
  )
}

/** The Dow takes a moment longer to load than the holdings, so it streams in after the charts. */
async function DowSection({ holdings, sectors }: { holdings: Holding[]; sectors: string[] }) {
  return <DowComparison dow={await loadDow(holdings, sectors)} sectors={sectors} />
}

function indexSeries(values: (number | null)[]) {
  const base = values.find(v => v !== null && v > 0)
  return values.map(v => (v !== null && base ? (v / base) * 100 : null))
}
