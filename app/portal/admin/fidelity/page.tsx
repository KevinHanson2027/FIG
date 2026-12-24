import Link from 'next/link'
import { requireMember } from '@/lib/auth'
import { getSectors } from '@/lib/data'
import { loadPortfolio, syncInfo } from '@/lib/holdings'
import { Card, NoAccess, PageHeader } from '@/components/portal/ui'
import { HoldingsImportButton } from '@/components/portal/HoldingsImportButton'
import { AdminTabs } from '../AdminTabs'

export const metadata = { title: 'Fidelity Uploads' }

export default async function FidelityPage() {
  const { access } = await requireMember()
  if (!access.isAdmin) return <NoAccess what="Fidelity uploads are for the co-presidents." />
  const [{ sync: last }, sectors] = await Promise.all([loadPortfolio(), getSectors()])
  const sync = syncInfo(last)
  return (
    <>
      <PageHeader title="Control Panel" description="Keep the portfolio matched to Fidelity." />
      <AdminTabs active="fidelity" />
      <Card title="Fidelity uploads"
        description={sync ? `Shares and cost from Fidelity, ${sync.label}. Uploaded ${sync.uploaded}.` : 'No Fidelity file uploaded yet.'}
        actions={<HoldingsImportButton sectors={sectors.filter(s => s.kind === 'investment').map(s => s.name)} lastUpload={sync?.uploaded ?? null} />}>
        <dl className="ui-dl">
          <dt>After every trade</dt>
          <dd>Positions, for shares, cost and cash. History, for purchase dates. Closed positions, if FIG sold something.</dd>
          <dt>Once a month</dt>
          <dd>Historical returns and Periodic returns (cumulative), for the performance chart.</dd>
        </dl>
        <p className="ui-hint" style={{ marginTop: 16 }}>You can choose several files at once and review every change before it saves. The result shows in <Link href="/portal/portfolio" className="ui-link">Portfolio</Link>.</p>
      </Card>
    </>
  )
}
