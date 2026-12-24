import { Suspense } from 'react'
import { cookies } from 'next/headers'
import Link from 'next/link'
import { ChevronRight, ClipboardCheck, ImagePlus, ListChecks, MessagesSquare, TriangleAlert } from 'lucide-react'
import { requireMember } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { getSectors } from '@/lib/data'
import { loadPortfolio } from '@/lib/holdings'
import { audienceOptions } from '@/lib/audience'
import { isAudienceArchived } from '@/lib/archive'
import { TASK_TEAMS } from '@/lib/tasks'
import { dateTime, dueLabel, priceTime, todayET } from '@/lib/format'
import type { Announcement, Task } from '@/lib/types'
import { PageHeader } from '@/components/portal/ui'
import { SectorTabs } from '@/components/portal/SectionTabs'
import { SelectNav } from '@/components/portal/SelectNav'
import { OpenCheckIn } from '@/components/portal/OpenCheckIn'
import { Announcements } from '@/components/portal/Announcements'
import { LivePortfolio } from '@/components/portal/LivePortfolio'
import { LivePrices } from '@/components/portal/LivePrices'
import { ReferButton } from '@/components/portal/ReferButton'
import { Calendar, News, Stocks } from './_overview/sections'

export const metadata = { title: 'Sector Workspace' }

const REMEMBER = 'fig-sector'

type Action = { href: string; icon: React.ReactNode; tone?: string; text: React.ReactNode }

// One sector at a time: its stocks, their news and its calendar, plus whatever
// needs the member. It opens on their own sector; anyone can look at another.
// Assignments, attendance, resources and interviews are its tabs.
export default async function SectorWorkspace({ searchParams }: { searchParams: { sector?: string } }) {
  const { member, access } = await requireMember()
  const supabase = await createClient()
  const today = todayET()
  const [sectors, { portfolio, seed }, tasksRes, interviewsRes, announcementsRes, toReview] = await Promise.all([
    getSectors(),
    loadPortfolio(),
    supabase.from('tasks').select('*').eq('assigned_to', member.id).in('team', TASK_TEAMS).in('status', ['todo', 'in_progress']).order('due_date', { ascending: true, nullsFirst: false }),
    supabase.from('interviews').select('id, scheduled_at, candidate:candidates(name)').eq('interviewer_id', member.id).eq('status', 'scheduled').order('scheduled_at'),
    supabase.from('announcements').select('*, author:members_directory(name)').order('pinned', { ascending: false }).order('created_at', { ascending: false }).limit(20),
    access.pmSectors.length
      ? supabase.from('tasks').select('id', { count: 'exact', head: true }).eq('team', 'sector').in('sector', access.pmSectors).eq('status', 'submitted')
      : Promise.resolve({ count: 0 }),
  ])

  const investment = sectors.filter(s => s.kind === 'investment')
  const names = investment.map(s => s.name)
  // Someone outside the investment sectors (a co-president, say) gets the last one they picked.
  const remembered = decodeURIComponent(cookies().get(REMEMBER)?.value ?? '')
  const shown = [searchParams.sector, member.sector, remembered].map(n => investment.find(s => s.name === n)).find(Boolean) ?? investment[0]

  const tasks = (tasksRes.data ?? []) as Task[]
  const interviews = (interviewsRes.data ?? []) as unknown as { id: string; scheduled_at: string | null; candidate: { name: string } | null }[]
  const announcements = ((announcementsRes.data ?? []) as (Announcement & { author: { name: string } | null })[])
    .filter(a => !isAudienceArchived(a)).slice(0, 6)
    .map(a => ({ ...a, author: a.author?.name ?? null }))

  // Everything that needs this person, most urgent first.
  const actions: Action[] = []
  if ((toReview.count ?? 0) > 0) actions.push({ href: '/portal/team?tab=tasks', icon: <ClipboardCheck size={16} />, tone: 'blue', text: <><strong>{toReview.count}</strong> submission{toReview.count === 1 ? '' : 's'} from your team to review</> })
  for (const iv of interviews.slice(0, 2)) actions.push({ href: '/portal/interviews', icon: <MessagesSquare size={16} />, tone: 'blue', text: <>Interview <strong>{iv.candidate?.name ?? 'a candidate'}</strong> · {dateTime(iv.scheduled_at)}</> })
  for (const t of tasks.slice(0, 3)) {
    const overdue = Boolean(t.due_date && t.due_date < today)
    actions.push({ href: '/portal/tasks', icon: overdue ? <TriangleAlert size={16} /> : <ListChecks size={16} />, tone: overdue ? 'amber' : 'gray', text: <><strong>{t.title}</strong> · {dueLabel(t.due_date)}</> })
  }
  if (tasks.length > 3) actions.push({ href: '/portal/tasks', icon: <ListChecks size={16} />, tone: 'gray', text: <>{tasks.length - 3} more assignment{tasks.length - 3 === 1 ? '' : 's'}</> })
  if (!member.bio || !member.headshot_url) {
    actions.push({ href: '/portal/profile', icon: <ImagePlus size={16} />, tone: 'green', text: <>Add your {member.headshot_url ? 'bio' : member.bio ? 'photo' : 'photo and bio'} to the FIG website</> })
  }

  const canManageAll = access.isAdmin || access.isPpgManager
  return (
    <LivePortfolio seed={seed}>
      <PageHeader
        title="Sector Workspace"
        description={<LivePrices quotedAt={portfolio.quotedAt} asOf={priceTime(portfolio.quotedAt)} />}
        actions={
          <>
            <ReferButton sectors={names} />
            {shown && <SelectNav param="sector" value={shown.name} label="Choose a sector" options={names.map(n => ({ value: n, label: n }))} remember={REMEMBER} />}
          </>
        }
      />
      <SectorTabs active="overview" memberId={member.id} />
      <OpenCheckIn member={member} inPpg={access.hasPpg} />

      {actions.length > 0 && (
        <div className="portal-actions">
          {actions.map((a, i) => (
            <Link key={i} href={a.href} className="portal-action">
              <span className={`dot${a.tone ? ` ${a.tone}` : ''}`}>{a.icon}</span>
              <span>{a.text}</span>
              <ChevronRight size={16} />
            </Link>
          ))}
        </div>
      )}

      <div className="ui-stack">
        {shown && (
          <Suspense key={`stocks-${shown.name}`} fallback={<Loading height={760} />}>
            <Stocks sector={shown.name} benchmark={shown.benchmark} canEdit={canManageAll || access.pmSectors.includes(shown.name)} canManageAll={canManageAll} sectorOptions={names} />
          </Suspense>
        )}
        <div className="ui-grid ui-grid-2" style={{ alignItems: 'start' }}>
          {shown && <Suspense key={`news-${shown.name}`} fallback={<Loading height={640} />}><News sector={shown.name} /></Suspense>}
          <Announcements items={announcements} postOptions={audienceOptions(access, sectors.map(s => s.name))} viewerId={member.id} isAdmin={access.isAdmin} />
        </div>
        {shown && <Suspense key={`calendar-${shown.name}`} fallback={<Loading height={760} />}><Calendar sector={shown.name} /></Suspense>}
      </div>
    </LivePortfolio>
  )
}

const Loading = ({ height }: { height: number }) => <div className="ui-skeleton" style={{ height }} />
