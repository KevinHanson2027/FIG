// Tab bars for nav items that group several pages: Sector Workspace and Portfolio.
import { createClient } from '@/lib/supabase/server'
import type { Access } from '@/lib/roles'
import { TASK_TEAMS } from '@/lib/tasks'
import { SubNav } from './ui'

// Keep these pages in step with the Sector Workspace item's `match` in Shell.tsx.
// PMs and co-presidents also get the tools that run a sector (app/portal/sector/[tool]).
export async function SectorTabs({ active, memberId, access }: {
  active: 'overview' | 'tasks' | 'attendance' | 'resources' | 'interviews' | 'assign' | 'take-attendance' | 'announcements' | 'roster'
  memberId: string
  access: Access
}) {
  const leads = access.canManageTeams
  const supabase = await createClient()
  const [tasks, interviews] = await Promise.all([
    supabase.from('tasks').select('id', { count: 'exact', head: true }).eq('assigned_to', memberId).in('team', TASK_TEAMS).in('status', ['todo', 'in_progress']),
    supabase.from('interviews').select('status').eq('interviewer_id', memberId).neq('status', 'cancelled'),
  ])
  const ivs = interviews.data ?? []
  return (
    <SubNav label="Sector Workspace" items={[
      { href: '/portal/sector', label: 'Overview', active: active === 'overview' },
      { href: '/portal/tasks', label: leads ? 'My assignments' : 'Assignments', active: active === 'tasks', count: tasks.count ?? 0 },
      { href: '/portal/attendance', label: leads ? 'My attendance' : 'Attendance', active: active === 'attendance' },
      { href: '/portal/resources', label: 'Resources', active: active === 'resources' },
      ...(ivs.length || active === 'interviews'
        ? [{ href: '/portal/interviews', label: 'Interviews', active: active === 'interviews', count: ivs.filter(i => i.status === 'scheduled').length }]
        : []),
      ...(leads ? [
        { href: '/portal/sector/assign', label: 'Assign work', active: active === 'assign' },
        { href: '/portal/sector/take-attendance', label: 'Take attendance', active: active === 'take-attendance' },
        { href: '/portal/sector/announcements', label: 'Announcements', active: active === 'announcements' },
      ] : []),
      // Co-presidents have every team's roster in the menu.
      ...(leads && !access.isAdmin ? [{ href: '/portal/team', label: 'Roster', active: active === 'roster' }] : []),
    ]} />
  )
}

export function PortfolioTabs({ active }: { active: 'overview' | 'holdings' | 'allocation' | 'closed' | 'heatmap' }) {
  return (
    <SubNav label="Portfolio" items={[
      { href: '/portal/portfolio', label: 'Overview', active: active === 'overview' },
      { href: '/portal/portfolio?tab=holdings', label: 'Holdings', active: active === 'holdings' },
      { href: '/portal/portfolio?tab=allocation', label: 'Allocation', active: active === 'allocation' },
      { href: '/portal/portfolio?tab=closed', label: 'Closed positions', active: active === 'closed' },
      { href: '/portal/portfolio?tab=heatmap', label: 'Heatmap', active: active === 'heatmap' },
    ]} />
  )
}
