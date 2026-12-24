import { isRoleArchived, withSaved } from '@/lib/archive'
import { requireMember } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { getSectors } from '@/lib/data'
import { isLeader } from '@/lib/members'
import type { MemberInternal, Placement, ProfileChange, RoleRequest } from '@/lib/types'
import { PageHeader } from '@/components/portal/ui'
import { ProfileTabs } from './ProfileTabs'
import ProfileEditor from './ProfileEditor'
import PlacementCard from './PlacementCard'
import { PlansForm, RolesCard } from './forms'

export const metadata = { title: 'My Profile' }

export default async function ProfilePage({ searchParams }: { searchParams: { tab?: string } }) {
  const { member, roles } = await requireMember()
  const tab = searchParams.tab === 'plans' ? 'plans' : 'profile'
  const sectors = await getSectors()
  const team = sectors.find(s => s.name === member.sector)

  const supabase = await createClient()

  if (tab === 'profile') {
    // No card until the placements table exists (schema v7).
    const placementRes = await supabase.from('placements').select('*').eq('member_id', member.id).maybeSingle()
    return (
      <>
        <PageHeader title="My Profile" description="Edit how you appear on the FIG website. Changes go live when you publish." />
        <ProfileTabs active="profile" />
        <ProfileEditor
          member={member}
          sectorName={member.sector}
          leader={isLeader(member.title, team)}
          publicUrl={member.is_public && team ? `/members/${team.slug}/${member.id}` : null}
        />
        {!placementRes.error && (
          <PlacementCard
            member={{ id: member.id, name: member.name, class_year: member.class_year }}
            placement={(placementRes.data as Placement | null) ?? null}
          />
        )}
      </>
    )
  }

  const [internalRes, sectorRes, requestsRes] = await Promise.all([
    supabase.from('member_internal').select('*').eq('member_id', member.id).maybeSingle(),
    supabase.from('profile_changes').select('*').eq('member_id', member.id).eq('status', 'pending').maybeSingle(),
    supabase.from('role_requests').select('*').eq('member_id', member.id).order('created_at', { ascending: false }).limit(12),
  ])
  const change = sectorRes.data as ProfileChange | null
  const pendingSector = change?.changes.sector ? { id: change.id, sector: change.changes.sector } : null

  return (
    <>
      <PageHeader title="My Profile" description="Your team, plans and roles." />
      <ProfileTabs active="plans" />
      <div className="ui-grid ui-grid-2">
        <PlansForm
          member={member}
          internal={(internalRes.data as MemberInternal | null) ?? null}
          sectors={withSaved(sectors.map(s => s.name), member.sector, pendingSector?.sector)}
          pendingSector={pendingSector}
        />
        <RolesCard
          roles={roles}
          requests={((requestsRes.data ?? []) as RoleRequest[]).filter(r => !isRoleArchived(r.role))}
          investmentSectors={sectors.filter(s => s.kind === 'investment').map(s => s.name)}
          memberId={member.id}
        />
      </div>
    </>
  )
}
