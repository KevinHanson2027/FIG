import { notFound } from 'next/navigation'
import { isAudienceArchived } from '@/lib/archive'
import { audienceOptions } from '@/lib/audience'
import { requireMember } from '@/lib/auth'
import { getSettings } from '@/lib/data'
import { createClient } from '@/lib/supabase/server'
import { pickTeam, REMEMBER_SECTOR } from '@/lib/teams'
import type { Announcement, Attendance, Meeting, MeetingKind, Task } from '@/lib/types'
import { Announcements } from '@/components/portal/Announcements'
import { AttendanceManager } from '@/components/portal/AttendanceManager'
import { SectorTabs } from '@/components/portal/SectionTabs'
import { SelectNav } from '@/components/portal/SelectNav'
import { TaskManager } from '@/components/portal/TaskManager'
import { NoAccess, PageHeader } from '@/components/portal/ui'

// The Sector Workspace tabs only Portfolio Managers and co-presidents have:
// assigning work, taking attendance and posting announcements, one team at a time.
const TOOLS = {
  assign: { title: 'Assign work', about: 'Give your analysts earnings reports, one-pagers, pitches and other work, and review what they submit.' },
  'take-attendance': { title: 'Take attendance', about: 'Add a meeting, open check-in, and mark who was there.' },
  announcements: { title: 'Announcements', about: 'Post updates. They show on everyone’s Sector Workspace who can see them.' },
} as const
type Tool = keyof typeof TOOLS
const isTool = (t: string): t is Tool => Object.keys(TOOLS).includes(t)

export function generateMetadata({ params }: { params: { tool: string } }) {
  return { title: isTool(params.tool) ? TOOLS[params.tool].title : 'Not found' }
}

export default async function SectorTool({ params, searchParams }: { params: { tool: string }; searchParams: { sector?: string } }) {
  const viewer = await requireMember()
  const { member, access } = viewer
  const { tool } = params
  if (!isTool(tool)) notFound()
  if (!access.canManageTeams) return <NoAccess what={`${TOOLS[tool].title} is for Portfolio Managers and co-presidents.`} />

  const { sectors, choices, team } = await pickTeam(viewer, searchParams.sector)
  const supabase = await createClient()
  const { data: people } = await supabase.from('members_directory').select('id, name, headshot_url')
    .eq('sector', team).eq('status', 'active').order('sort_order').order('name')
  const members = (people ?? []) as { id: string; name: string; headshot_url: string | null }[]

  let body: React.ReactNode
  if (tool === 'assign') {
    const [tasksRes, holdingsRes] = await Promise.all([
      supabase.from('tasks').select('*, assignee:members_directory!tasks_assigned_to_fkey(name)').eq('team', 'sector').eq('sector', team)
        .order('created_at', { ascending: false }).limit(400),
      supabase.from('holdings').select('ticker').eq('sector', team).eq('is_active', true),
    ])
    const tasks = ((tasksRes.data ?? []) as (Task & { assignee: { name: string } | null })[]).map(t => ({ ...t, assignee: t.assignee?.name ?? null }))
    body = <TaskManager key={team} team="sector" sector={team} members={members} tasks={tasks}
      tickers={(holdingsRes.data ?? []).map(h => h.ticker).filter(Boolean) as string[]} />
  } else if (tool === 'take-attendance') {
    const { term } = await getSettings()
    const { data: meetingRows } = await supabase.from('meetings').select('*').gte('meeting_date', term.starts_on)
      .order('meeting_date', { ascending: false }).order('created_at', { ascending: false })
    const meetings = ((meetingRows ?? []) as Meeting[]).filter(m => m.kind === 'general' || m.kind === 'event' || (m.kind === 'sector' && m.sector === team))
    const { data: recordRows } = meetings.length && members.length
      ? await supabase.from('attendance').select('*').in('meeting_id', meetings.map(m => m.id)).in('member_id', members.map(m => m.id))
      : { data: [] }
    const createKinds: MeetingKind[] = access.isAdmin ? ['general', 'sector', 'event'] : ['sector']
    body = <AttendanceManager key={team} meetings={meetings} records={(recordRows ?? []) as Attendance[]} members={members}
      createKinds={createKinds} sector={team} defaultTitle={`${team} meeting`}
      editableMeetingIds={meetings.filter(m => access.isAdmin || (m.kind === 'sector' && access.pmSectors.includes(m.sector ?? ''))).map(m => m.id)} />
  } else {
    const { data } = await supabase.from('announcements').select('*, author:members_directory(name)')
      .order('pinned', { ascending: false }).order('created_at', { ascending: false }).limit(200)
    const items = ((data ?? []) as (Announcement & { author: { name: string } | null })[])
      .filter(a => !isAudienceArchived(a) && (a.audience !== 'sector' || a.sector === team))
      .map(a => ({ ...a, author: a.author?.name ?? null }))
    // The team on screen comes first, so it's the one a new post goes to.
    const options = audienceOptions(access, sectors.map(s => s.name)).sort((a, b) => Number(b.sector === team) - Number(a.sector === team))
    body = <Announcements key={team} items={items} postOptions={options} viewerId={member.id} isAdmin={access.isAdmin} />
  }

  return (
    <>
      <PageHeader title="Sector Workspace" description={TOOLS[tool].about}
        actions={choices.length > 1 ? <SelectNav param="sector" value={team} label="Choose a sector" options={choices.map(s => ({ value: s, label: s }))} remember={REMEMBER_SECTOR} /> : null} />
      <SectorTabs active={tool} memberId={member.id} access={access} />
      {body}
    </>
  )
}
