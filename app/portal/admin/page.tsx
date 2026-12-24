import Link from 'next/link'
import { ChevronRight, TriangleAlert } from 'lucide-react'
import { isRoleArchived } from '@/lib/archive'
import { requireMember } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { getSectors } from '@/lib/data'
import { getPendingResets } from '@/lib/passwordResets'
import type { Member, MemberInternal, ProfileChange, RoleGrant, RoleRequest } from '@/lib/types'
import { NoAccess, PageHeader } from '@/components/portal/ui'
import Approvals, { type PasswordReset } from './Approvals'
import { AdminTabs } from './AdminTabs'

export const metadata = { title: 'Control Panel' }

export default async function AdminHome() {
  const { access } = await requireMember()
  if (!access.isAdmin) return <NoAccess what="The Control Panel is for the co-presidents." />
  const supabase = await createClient()

  const [pendingRes, roleReqRes, changeRes, activeRes, rolesRes, sectors, resetRequests] = await Promise.all([
    supabase.from('members_directory').select('*').eq('status', 'pending').order('created_at'),
    supabase.from('role_requests').select('*, member:members_directory!role_requests_member_id_fkey(name, sector, title, headshot_url)').eq('status', 'pending').order('created_at'),
    supabase.from('profile_changes').select('*, member:members_directory!profile_changes_member_id_fkey(*)').eq('status', 'pending').order('created_at'),
    supabase.from('members_directory').select('id, name, email, user_id, class_year, sector, title, headshot_url').eq('status', 'active'),
    supabase.from('member_roles').select('member_id, role, sector'),
    getSectors(),
    getPendingResets(),
  ])
  const pending = (pendingRes.data ?? []) as Member[]
  const { data: internalRows } = pending.length
    ? await supabase.from('member_internal').select('*').in('member_id', pending.map(p => p.id))
    : { data: [] as MemberInternal[] }
  const internalOf = new Map(((internalRows ?? []) as MemberInternal[]).map(n => [n.member_id, n]))
  const pendingIds = new Set(pending.map(p => p.id))
  const allRoleRequests = (roleReqRes.data ?? []) as (RoleRequest & { member: Pick<Member, 'name' | 'sector' | 'title' | 'headshot_url'> | null })[]

  const roles = (rolesRes.data ?? []) as (RoleGrant & { member_id: string })[]
  const active = (activeRes.data ?? []) as Pick<Member, 'id' | 'name' | 'email' | 'user_id' | 'class_year' | 'sector' | 'title' | 'headshot_url'>[]
  const nameOf = new Map(active.map(m => [m.id, m.name]))
  const byEmail = new Map(active.filter(m => m.email).map(m => [m.email!.toLowerCase(), m]))
  const adminIds = new Set(roles.filter(r => r.role === 'admin').map(r => r.member_id))
  const resets: PasswordReset[] = resetRequests.flatMap(r => {
    const m = byEmail.get(r.email)
    return m ? [{ member: m, requested_at: r.requested_at, isAdmin: adminIds.has(m.id) }] : []
  })
  const pmBySector = new Map<string, string[]>()
  for (const r of roles) if (r.role === 'portfolio_manager' && r.sector) pmBySector.set(r.sector, [...(pmBySector.get(r.sector) ?? []), nameOf.get(r.member_id) ?? '—'])

  const warnings: { text: string; href: string }[] = []
  const noPm = sectors.filter(s => s.kind === 'investment' && !pmBySector.get(s.name)?.length).map(s => s.name)
  if (noPm.length) warnings.push({ text: `No Portfolio Manager for ${noPm.join(', ')}`, href: '/portal/admin/members' })
  for (const [role, label] of [['ppg_manager', 'PPG Manager'], ['recruiting', 'Recruiting lead'], ['marketing', 'Marketing']] as const) {
    if (!isRoleArchived(role) && !roles.some(r => r.role === role)) warnings.push({ text: `No one is assigned as ${label}`, href: '/portal/admin/members' })
  }
  const noEmail = active.filter(m => !m.email).length
  if (noEmail) warnings.push({ text: `${noEmail} active member${noEmail === 1 ? ' has' : 's have'} no email, so they can't sign in`, href: '/portal/admin/members?account=no-email' })
  const noYear = active.filter(m => !m.class_year).length
  if (noYear) warnings.push({ text: `${noYear} member${noYear === 1 ? ' has' : 's have'} no graduation year, so graduation can't find them`, href: '/portal/admin/members?account=no-year' })

  // An applicant's requests all show, because approving them grants every one.
  const roleRequests = allRoleRequests.filter(r => !pendingIds.has(r.member_id) && !isRoleArchived(r.role))
  const waiting = pending.length + roleRequests.length + (changeRes.data?.length ?? 0) + resets.length

  return (
    <>
      <PageHeader title="Control Panel" description={`${active.length} active members · ${active.filter(m => m.user_id).length} signed up`} />
      <AdminTabs active="inbox" inbox={waiting} />

      <Approvals
        applications={pending.map(p => ({
          member: p,
          internal: internalOf.get(p.id) ?? null,
          requests: allRoleRequests.filter(r => r.member_id === p.id).map(r => ({ role: r.role, sector: r.sector })),
        }))}
        roleRequests={roleRequests}
        profileChanges={(changeRes.data ?? []) as (ProfileChange & { member: Member | null })[]}
        resets={resets}
        pmBySector={Object.fromEntries(pmBySector)}
      />

      {warnings.length > 0 && (
        <section className="ui-card" style={{ marginTop: 20 }}>
          <div className="ui-card-head"><div><h2><TriangleAlert size={18} /> Gaps to fill</h2><p>Things that keep parts of the portal from working fully.</p></div></div>
          <ul className="ui-list">
            {warnings.map(w => (
              <li key={w.text}>
                <Link href={w.href} className="ui-list-item">
                  <div className="ui-list-main"><div className="ui-list-title" style={{ fontWeight: 500 }}>{w.text}</div></div>
                  <ChevronRight size={16} style={{ color: 'var(--ui-faint)' }} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}
