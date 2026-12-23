import { Suspense } from 'react'
import { requireMember } from '@/lib/auth'
import { getSectors, getSettings } from '@/lib/data'
import { firstName, greeting } from '@/lib/format'
import { Card, PageHeader } from '@/components/portal/ui'
import { SelectNav } from '@/components/portal/SelectNav'
import { ALL_SECTORS, PortfolioNews, newsOptions } from '@/components/portal/PortfolioNews'
import { OpenCheckIn } from '@/components/portal/OpenCheckIn'
import { MoversPanel, SnapshotPanel } from './_home/market'

export const metadata = { title: 'Home' }

// Three panels: the portfolio & market snapshot, today's biggest movers and
// portfolio news (both filterable by sector). Assignments, attendance and
// announcements live in the Sector Workspace.
export default async function PortalHome({ searchParams }: { searchParams: { news?: string } }) {
  const { member, access } = await requireMember()
  const [settings, sectors] = await Promise.all([getSettings(), getSectors()])
  const investment = sectors.filter(s => s.kind === 'investment').map(s => s.name)
  const newsSector = searchParams.news && investment.includes(searchParams.news) ? searchParams.news : ALL_SECTORS

  return (
    <>
      <PageHeader
        title={`${greeting()}, ${firstName(member.name)}`}
        description={`${member.title ?? `${member.sector} Analyst`} · ${settings.term.name}`}
      />

      {/* Only shows while a meeting has check-in open. */}
      <OpenCheckIn member={member} inPpg={access.hasPpg} />

      <Suspense fallback={<div className="ui-skeleton" style={{ height: 250, marginBottom: 24, borderRadius: 8 }} />}>
        <SnapshotPanel />
      </Suspense>

      <div className="ui-grid ui-grid-2">
        <Suspense fallback={<div className="ui-skeleton" style={{ height: 360, borderRadius: 8 }} />}>
          <MoversPanel />
        </Suspense>
        <Card
          title="Portfolio news"
          actions={<SelectNav param="news" value={newsSector} label="News for sector" options={newsOptions(investment)} />}
          tight
        >
          <Suspense key={newsSector} fallback={<div className="ui-skeleton" style={{ height: 300, margin: 24 }} />}>
            <PortfolioNews sector={newsSector} limit={5} />
          </Suspense>
        </Card>
      </div>
    </>
  )
}
