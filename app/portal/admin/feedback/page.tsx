import { requireMember } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import type { SiteFeedback } from '@/lib/types'
import { NoAccess, Notice, PageHeader } from '@/components/portal/ui'
import { AdminTabs } from '../AdminTabs'
import FeedbackInbox, { type FeedbackRow } from './FeedbackInbox'

export const metadata = { title: 'Website Feedback' }

export default async function FeedbackPage() {
  const { access } = await requireMember()
  if (!access.isAdmin) return <NoAccess what="Website feedback is for the co-presidents." />
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('site_feedback')
    .select('*, member:members_directory(name, email)')
    .order('created_at', { ascending: false })
    .limit(300)
  const rows = (data ?? []) as (SiteFeedback & { member: { name: string; email: string | null } | null })[]
  const items: FeedbackRow[] = rows.map(r => ({ ...r, from: r.member?.name ?? 'A former member', email: r.member?.email ?? null }))
  const open = items.filter(i => i.status === 'open').length

  return (
    <>
      <PageHeader title="Control Panel" description="Requests sent from the portal's Website feedback button. Each one is also emailed to the website owner." />
      <AdminTabs active="feedback" feedback={open} />
      {error ? (
        <section className="ui-card"><div className="ui-card-body">
          <Notice tone="warn">
            Website feedback needs the latest database update. Run <code className="ui-code">supabase/schema.sql</code> in Supabase (SETUP.md, step 1).
          </Notice>
        </div></section>
      ) : <FeedbackInbox items={items} />}
    </>
  )
}
