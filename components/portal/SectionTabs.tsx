// Tab bars for nav items that group several pages: Sector Workspace and Portfolio.
import { createClient } from '@/lib/supabase/server'
import { TASK_TEAMS } from '@/lib/tasks'
import { SubNav } from './ui'

// Keep these pages in step with the Sector Workspace item's `match` in Shell.tsx.
export async function SectorTabs({ active, memberId }: { active: 'overview' | 'tasks' | 'attendance' | 'resources' | 'interviews'; memberId: string }) {
  const supabase = await createClient()
  const [tasks, interviews] = await Promise.all([
    supabase.from('tasks').select('id', { count: 'exact', head: true }).eq('assigned_to', memberId).in('team', TASK_TEAMS).in('status', ['todo', 'in_progress']),
    supabase.from('interviews').select('status').eq('interviewer_id', memberId).neq('status', 'cancelled'),
  ])
  const ivs = interviews.data ?? []
  return (
    <SubNav label="Sector Workspace" items={[
      { href: '/portal/sector', label: 'Overview', active: active === 'overview' },
      { href: '/portal/tasks', label: 'Assignments', active: active === 'tasks', count: tasks.count ?? 0 },
      { href: '/portal/attendance', label: 'Attendance', active: active === 'attendance' },
      { href: '/portal/resources', label: 'Resources', active: active === 'resources' },
      ...(ivs.length || active === 'interviews'
        ? [{ href: '/portal/interviews', label: 'Interviews', active: active === 'interviews', count: ivs.filter(i => i.status === 'scheduled').length }]
        : []),
    ]} />
  )
}

export function PortfolioTabs({ active }: { active: 'overview' | 'holdings' | 'allocation' | 'closed' | 'heatmap' | 'calendar' | 'markets' }) {
  return (
    <SubNav label="Portfolio" items={[
      { href: '/portal/portfolio', label: 'Overview', active: active === 'overview' },
      { href: '/portal/portfolio?tab=holdings', label: 'Holdings', active: active === 'holdings' },
      { href: '/portal/portfolio?tab=allocation', label: 'Allocation', active: active === 'allocation' },
      { href: '/portal/portfolio?tab=closed', label: 'Closed positions', active: active === 'closed' },
      { href: '/portal/portfolio?tab=heatmap', label: 'Heatmap', active: active === 'heatmap' },
      { href: '/portal/portfolio?tab=calendar', label: 'Calendar', active: active === 'calendar' },
      { href: '/portal/tools', label: 'Markets', active: active === 'markets' },
    ]} />
  )
}
