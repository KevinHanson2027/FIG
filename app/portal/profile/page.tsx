import { requireMember } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { getSectors } from '@/lib/data'
import { isLeader } from '@/lib/members'
import type { Placement } from '@/lib/types'
import { PageHeader } from '@/components/portal/ui'
import ProfileEditor from './ProfileEditor'
import PlacementCard from './PlacementCard'
import PasswordForm from './PasswordForm'

export const metadata = { title: 'My Profile' }

// Everything a member can change about themselves, on one page: how they look
// on the website, their internship or job, and their password.
export default async function ProfilePage() {
  const { member, email } = await requireMember()
  const supabase = await createClient()
  const [sectors, placement] = await Promise.all([
    getSectors(),
    supabase.from('placements').select('*').eq('member_id', member.id).maybeSingle(),
  ])
  const team = sectors.find(s => s.name === member.sector)
  return (
    <>
      <PageHeader title="My Profile" description="How you appear on the FIG website. Changes go live when you publish." />
      <ProfileEditor
        member={member}
        sectorName={member.sector}
        leader={isLeader(member.title, team)}
        publicUrl={member.is_public && team ? `/members/${team.slug}/${member.id}` : null}
      />
      <div className="ui-grid ui-grid-2 profile-more">
        {/* No card until the placements table exists (schema v7). */}
        {!placement.error && (
          <PlacementCard
            member={{ id: member.id, name: member.name, class_year: member.class_year }}
            placement={(placement.data as Placement | null) ?? null}
          />
        )}
        <PasswordForm email={email} />
      </div>
    </>
  )
}
