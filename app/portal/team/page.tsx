import { redirect } from 'next/navigation'
import { isRoleArchived } from '@/lib/archive'
import { requireMember } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { getSettings } from '@/lib/data'
import { summarize } from '@/lib/attendance'
import { TASK_TEAMS } from '@/lib/tasks'
import { pickTeam, REMEMBER_SECTOR } from '@/lib/teams'
import { todayET } from '@/lib/format'
import type { Attendance, Meeting, Member, MemberInternal, RoleGrant } from '@/lib/types'
import { NoAccess, PageHeader } from '@/components/portal/ui'
import { SelectNav } from '@/components/portal/SelectNav'
import { SectorTabs } from '@/components/portal/SectionTabs'
import Roster, { type RosterRow } from './Roster'

export const metadata = { title: 'Roster' }

export default async function TeamPage({ searchParams }: { searchParams: { sector?: string; tab?: string } }) {
  // Older links: this page used to hold these too.
  if (searchParams.tab === 'tasks') redirect('/portal/sector/assign')
  if (searchParams.tab === 'attendance') redirect('/portal/sector/take-attendance')
  const viewer = await requireMember()
  const { member, access } = viewer
  if (!access.canManageTeams) return <NoAccess what="Roster is for co-presidents and Portfolio Managers." />

  const [{ choices, team: sector }, settings] = await Promise.all([pickTeam(viewer, searchParams.sector), getSettings()])
  const today = todayET()

  const supabase = await createClient()
  const { data: memberRows } = await supabase
    .from('members_directory')
    .select('*')
    .eq('sector', sector)
    .eq('status', 'active')
    .order('sort_order')
    .order('name')
  const members = (memberRows ?? []) as Member[]
  const ids = members.map(m => m.id)

  const [internalRes, rolesRes, tasksRes, meetingsRes, recordsRes] = await Promise.all([
    supabase.from('member_internal').select('*').in('member_id', ids),
    supabase.from('member_roles').select('member_id, role, sector').in('member_id', ids),
    supabase.from('tasks').select('assigned_to, status').in('assigned_to', ids).in('team', TASK_TEAMS).neq('status', 'done'),
    supabase.from('meetings').select('*').gte('meeting_date', settings.term.starts_on),
    supabase.from('attendance').select('*').in('member_id', ids),
  ])
  const internal = new Map(((internalRes.data ?? []) as MemberInternal[]).map(i => [i.member_id, i]))
  const roles = ((rolesRes.data ?? []) as (RoleGrant & { member_id: string })[]).filter(r => !isRoleArchived(r.role))
  const meetings = (meetingsRes.data ?? []) as Meeting[]
  const records = (recordsRes.data ?? []) as Attendance[]
  const rows: RosterRow[] = members.map(m => {
    const mine = roles.filter(r => r.member_id === m.id)
    const inPpg = mine.some(r => r.role === 'ppg_member' || r.role === 'ppg_manager')
    const att = summarize(meetings, records, m, { inPpg, since: settings.term.starts_on, today })
    return {
      member: m,
      internal: internal.get(m.id) ?? null,
      roles: mine.map(r => ({ role: r.role, sector: r.sector })),
      attendance: { rate: att.rate, present: att.present, late: att.late, excused: att.excused, absent: att.absent },
      openTasks: (tasksRes.data ?? []).filter(t => t.assigned_to === m.id).length,
    }
  })

  return (
    <>
      <PageHeader
        title={access.isAdmin ? 'Roster' : 'Sector Workspace'}
        description={`${sector} · ${members.length} active member${members.length === 1 ? '' : 's'} · ${settings.term.name}`}
        actions={choices.length > 1 ? <SelectNav param="sector" value={sector} label="Choose sector" options={choices.map(s => ({ value: s, label: s }))} remember={REMEMBER_SECTOR} /> : null}
      />
      {!access.isAdmin && <SectorTabs active="roster" memberId={member.id} access={access} />}
      <Roster rows={rows} sector={sector} termName={settings.term.name} />
    </>
  )
}
