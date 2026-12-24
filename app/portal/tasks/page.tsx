import { requireMember } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { TASK_TEAMS } from '@/lib/tasks'
import type { Task } from '@/lib/types'
import { PageHeader } from '@/components/portal/ui'
import { SectorTabs } from '@/components/portal/SectionTabs'
import MyTasks from './MyTasks'

export const metadata = { title: 'Assignments' }

export default async function TasksPage() {
  const { member, access } = await requireMember()
  const supabase = await createClient()
  const { data } = await supabase
    .from('tasks')
    .select('*, assigner:members_directory!tasks_assigned_by_fkey(name)')
    .eq('assigned_to', member.id)
    .in('team', TASK_TEAMS)
    .order('due_date', { ascending: true, nullsFirst: false })
    .order('created_at', { ascending: false })
  const tasks = ((data ?? []) as (Task & { assigner: { name: string } | null })[]).map(t => ({ ...t, assigner: t.assigner?.name ?? null }))

  return (
    <>
      <PageHeader title="Sector Workspace" description="Your assignments. Attach a link to your work, then submit it for review." />
      <SectorTabs active="tasks" memberId={member.id} access={access} />
      <MyTasks tasks={tasks} />
    </>
  )
}
