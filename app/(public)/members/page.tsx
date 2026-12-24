import type { Metadata } from 'next'
import { getSectors } from '@/lib/data'
import { getPageText } from '@/lib/getPageContent'
import { isLeader, type ListedMember, type MemberCardInfo } from '@/lib/members'
import { createClient } from '@/lib/supabase/server'
import { MembersDirectory } from '@/components/public/MembersDirectory'

export const metadata: Metadata = {
  title: 'Members',
  description: 'Meet the students who run the Fairfield Investment Group, from the Executive Leadership Team to every sector.',
}

export default async function MembersPage() {
  const supabase = await createClient()
  const [c, teams, { data }] = await Promise.all([
    getPageText('members'),
    getSectors(),
    supabase.from('members_directory').select('id, name, title, email, linkedin_url, headshot_url, sector')
      .eq('status', 'active').eq('is_public', true).order('sort_order').order('name'),
  ])

  // Team by team in the website's order. People in a hidden team aren't listed.
  const people = (data ?? []) as (MemberCardInfo & { sector: string })[]
  const members: ListedMember[] = teams.flatMap(t =>
    people.filter(m => m.sector === t.name).map(m => ({ ...m, team: t.slug, leader: isLeader(m.title, t) })))

  return (
    <>
      <section className="page-hero">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={c('hero_image')} alt="Fairfield Investment Group members" />
        <div className="page-hero-content">
          <h1>{c('hero_title')}</h1>
          <p>{c('hero_subtitle')}</p>
        </div>
      </section>

      {members.length > 0
        ? <MembersDirectory members={members} teams={teams.map(({ name, slug, kind }) => ({ name, slug, kind }))} />
        : <p className="directory-none">Member profiles are being updated. Check back soon.</p>}
    </>
  )
}
