import Link from 'next/link'
import { CalendarCheck, ChevronRight, ClipboardCheck, ImagePlus, Inbox, ListChecks, MessagesSquare, TriangleAlert } from 'lucide-react'
import { requireMember } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { getSectors, getSettings } from '@/lib/data'
import { summarize } from '@/lib/attendance'
import { audienceOptions } from '@/lib/audience'
import { isAudienceArchived } from '@/lib/archive'
import { TASK_TEAMS } from '@/lib/tasks'
import { dateTime, dueLabel, pct, todayET } from '@/lib/format'
import type { Announcement, Attendance, Meeting, Task } from '@/lib/types'
import { PageHeader, Stat } from '@/components/portal/ui'
import { SectorTabs } from '@/components/portal/SectionTabs'
import { OpenCheckIn } from '@/components/portal/OpenCheckIn'
import { Announcements } from '@/components/portal/Announcements'
import { ReferButton } from '@/components/portal/ReferButton'

export const metadata = { title: 'Sector Workspace' }

type Action = { href: string; icon: React.ReactNode; tone?: string; text: React.ReactNode }

// The member's team space: what needs them, attendance and announcements.
// Assignments, attendance history, resources and interviews are its tabs.
export default async function SectorWorkspace() {
  const { member, access } = await requireMember()
  const supabase = await createClient()
  const [settings, sectors] = await Promise.all([getSettings(), getSectors()])
  const today = todayET()

  const [tasksRes, interviewsRes, meetingsRes, attendanceRes, announcementsRes, toReview] = await Promise.all([
    supabase.from('tasks').select('*').eq('assigned_to', member.id).in('team', TASK_TEAMS).neq('status', 'done').order('due_date', { ascending: true, nullsFirst: false }),
    supabase.from('interviews').select('id, scheduled_at, candidate:candidates(name)').eq('interviewer_id', member.id).eq('status', 'scheduled').order('scheduled_at'),
    supabase.from('meetings').select('*').gte('meeting_date', settings.term.starts_on).order('meeting_date', { ascending: false }),
    supabase.from('attendance').select('*').eq('member_id', member.id),
    supabase.from('announcements').select('*, author:members_directory(name)').order('pinned', { ascending: false }).order('created_at', { ascending: false }).limit(20),
    access.pmSectors.length
      ? supabase.from('tasks').select('id', { count: 'exact', head: true }).eq('team', 'sector').in('sector', access.pmSectors).eq('status', 'submitted')
      : Promise.resolve({ count: 0 }),
  ])

  const tasks = (tasksRes.data ?? []) as Task[]
  const interviews = (interviewsRes.data ?? []) as unknown as { id: string; scheduled_at: string | null; candidate: { name: string } | null }[]
  const attendance = summarize((meetingsRes.data ?? []) as Meeting[], (attendanceRes.data ?? []) as Attendance[], member, { inPpg: access.hasPpg, since: settings.term.starts_on, today })
  const announcements = ((announcementsRes.data ?? []) as (Announcement & { author: { name: string } | null })[])
    .filter(a => !isAudienceArchived(a)).slice(0, 6)
    .map(a => ({ ...a, author: a.author?.name ?? null }))
  const postOptions = audienceOptions(access, sectors.map(s => s.name))

  // Everything that needs this person, most urgent first.
  const actions: Action[] = []
  if ((toReview.count ?? 0) > 0) actions.push({ href: '/portal/team?tab=tasks', icon: <ClipboardCheck size={16} />, tone: 'blue', text: <><strong>{toReview.count}</strong> submission{toReview.count === 1 ? '' : 's'} from your team to review</> })
  for (const iv of interviews.slice(0, 2)) actions.push({ href: '/portal/interviews', icon: <MessagesSquare size={16} />, tone: 'blue', text: <>Interview <strong>{iv.candidate?.name ?? 'a candidate'}</strong> · {dateTime(iv.scheduled_at)}</> })
  const open = tasks.filter(t => t.status !== 'submitted')
  for (const t of open.slice(0, 3)) {
    const overdue = Boolean(t.due_date && t.due_date < today)
    actions.push({ href: '/portal/tasks', icon: overdue ? <TriangleAlert size={16} /> : <ListChecks size={16} />, tone: overdue ? 'amber' : 'gray', text: <><strong>{t.title}</strong> · {dueLabel(t.due_date)}</> })
  }
  if (open.length > 3) actions.push({ href: '/portal/tasks', icon: <ListChecks size={16} />, tone: 'gray', text: <>{open.length - 3} more assignment{open.length - 3 === 1 ? '' : 's'}</> })
  if (!member.bio || !member.headshot_url) {
    actions.push({ href: '/portal/profile', icon: <ImagePlus size={16} />, tone: 'green', text: <>Add your {member.headshot_url ? 'bio' : member.bio ? 'photo' : 'photo and bio'} to the FIG website</> })
  }

  return (
    <>
      <PageHeader
        title="Sector Workspace"
        description={`${member.sector} · ${settings.term.name}`}
        actions={<ReferButton sectors={sectors.filter(s => s.kind === 'investment').map(s => s.name)} />}
      />
      <SectorTabs active="overview" memberId={member.id} />
      <OpenCheckIn member={member} inPpg={access.hasPpg} />

      {actions.length > 0 ? (
        <div className="portal-actions">
          {actions.map((a, i) => (
            <Link key={i} href={a.href} className="portal-action">
              <span className={`dot${a.tone ? ` ${a.tone}` : ''}`}>{a.icon}</span>
              <span>{a.text}</span>
              <ChevronRight size={16} />
            </Link>
          ))}
        </div>
      ) : (
        <div className="portal-actions">
          <div className="portal-action"><span className="dot green"><Inbox size={16} /></span><span>You&apos;re all caught up.</span></div>
        </div>
      )}

      <div className="ui-grid ui-grid-main">
        <Announcements items={announcements} postOptions={postOptions} viewerId={member.id} isAdmin={access.isAdmin} />
        <Link href="/portal/attendance" className="portal-tile-link" style={{ alignSelf: 'start' }}>
          <Stat
            label={`Attendance · ${settings.term.name}`}
            icon={<CalendarCheck size={15} />}
            value={attendance.rate === null ? '—' : pct(attendance.rate, 0, false)}
            sub={attendance.rows.length ? `${attendance.present + attendance.late} of ${attendance.present + attendance.late + attendance.absent} meetings` : 'No meetings yet'}
          />
        </Link>
      </div>
    </>
  )
}
