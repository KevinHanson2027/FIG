import { Suspense } from 'react'
import { requireMember } from '@/lib/auth'
import { firstName, greeting } from '@/lib/format'
import { PageHeader } from '@/components/portal/ui'
import { OpenCheckIn } from '@/components/portal/OpenCheckIn'
import { Calendar, Economy, Fund, Markets, News, PriceStatus } from './_dashboard/sections'

export const metadata = { title: 'Dashboard' }

// The market at a glance: prices, headlines, the US economy and the calendar.
// FIG's own numbers are on Portfolio, a sector's stocks in the Sector Workspace.
export default async function Dashboard() {
  const { member, access } = await requireMember()
  return (
    <>
      <PageHeader
        title={`${greeting()}, ${firstName(member.name)}`}
        description={<Suspense fallback="Loading prices…"><PriceStatus /></Suspense>}
        actions={<Suspense fallback={null}><Fund /></Suspense>}
      />

      {/* Only shows while a meeting has check-in open. */}
      <OpenCheckIn member={member} inPpg={access.hasPpg} />

      <div className="ui-stack">
        <Suspense fallback={<Loading height={660} />}><Markets /></Suspense>
        <div className="ui-grid ui-grid-2">
          <Suspense fallback={<Loading height={760} />}><News /></Suspense>
          <Suspense fallback={<Loading height={760} />}><Economy /></Suspense>
        </div>
        <Suspense fallback={<Loading height={760} />}><Calendar canEdit={access.canManagePpg} /></Suspense>
      </div>
    </>
  )
}

const Loading = ({ height }: { height: number }) => <div className="ui-skeleton" style={{ height }} />
