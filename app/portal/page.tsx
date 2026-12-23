import { Suspense } from 'react'
import { Newspaper } from 'lucide-react'
import { requireMember } from '@/lib/auth'
import { getSectors, getSettings } from '@/lib/data'
import { firstName, greeting } from '@/lib/format'
import { Card } from '@/components/portal/ui'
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
      <div className="portal-hello">
        <div>
          <h1>{greeting()}, {firstName(member.name)}</h1>
          <p>{member.title ?? `${member.sector} Analyst`} · {settings.term.name}</p>
        </div>
      </div>

      {/* Only shows while a meeting has check-in open. */}
      <OpenCheckIn member={member} inPpg={access.hasPpg} />

      <Suspense fallback={<div className="ui-skeleton" style={{ height: 250, marginBottom: 20, borderRadius: 12 }} />}>
        <SnapshotPanel />
      </Suspense>

      <div className="ui-grid ui-grid-2">
        <Suspense fallback={<div className="ui-skeleton" style={{ height: 360 }} />}>
          <MoversPanel />
        </Suspense>
        <Card
          title={<><Newspaper size={18} /> Portfolio news</>}
          actions={<SelectNav param="news" value={newsSector} label="News for sector" options={newsOptions(investment)} />}
          tight
        >
          <Suspense key={newsSector} fallback={<div className="ui-skeleton" style={{ height: 300, margin: 20 }} />}>
            <PortfolioNews sector={newsSector} limit={7} />
          </Suspense>
        </Card>
      </div>
    </>
  )
}
