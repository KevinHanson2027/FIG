// The meeting check-in banner. Server Component: renders nothing unless a
// meeting this member belongs to has check-in open (today, give or take a day).
import { createClient } from '@/lib/supabase/server'
import { daysUntil } from '@/lib/format'
import type { Meeting, Member } from '@/lib/types'
import { CheckIn } from './CheckIn'

export async function OpenCheckIn({ member, inPpg }: { member: Pick<Member, 'id' | 'sector'>; inPpg: boolean }) {
  const supabase = await createClient()
  const { data } = await supabase.from('meetings').select('*').eq('checkin_open', true)
  const open = ((data ?? []) as Meeting[])
    .filter(m => Math.abs(daysUntil(m.meeting_date)) <= 1)
    .filter(m => (m.kind !== 'sector' || m.sector === member.sector) && (m.kind !== 'ppg' || inPpg))
  if (open.length === 0) return null
  const { data: records } = await supabase.from('attendance').select('meeting_id').eq('member_id', member.id).in('meeting_id', open.map(m => m.id))
  const mine = new Set((records ?? []).map(r => r.meeting_id as string))
  return <CheckIn openMeetings={open.map(m => ({ id: m.id, title: m.title, checkedIn: mine.has(m.id) }))} />
}
