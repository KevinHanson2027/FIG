'use client'
// The Members page's cards, with a search bar and team filters. The Executive
// Leadership Team comes first and has its own card.
import { useEffect } from 'react'
import { LEADERSHIP_TEAM, type ListedMember } from '@/lib/members'
import { search } from '@/lib/search'
import type { Sector } from '@/lib/types'
import { rememberMembersList } from './BackToMembers'
import { ALL, Directory, useDirectory } from './Directory'
import { LeaderCard, MemberCard } from './MemberProfile'

type Team = Pick<Sector, 'name' | 'slug' | 'kind'>

export function MembersDirectory({ members, teams }: { members: ListedMember[]; teams: Team[] }) {
  const filters = (list: Team[]) => list.map(t => ({ id: t.slug, label: t.kind === 'leadership' ? LEADERSHIP_TEAM : t.name }))
  const dir = useDirectory({
    param: 'team',
    groups: [
      { filters: [{ id: ALL, label: 'All members' }, ...filters(teams.filter(t => t.kind !== 'investment'))] },
      { heading: 'Sectors', filters: filters(teams.filter(t => t.kind === 'investment')) },
    ],
    start: ALL,
  })
  useEffect(() => rememberMembersList(dir.here), [dir.here])

  const team = teams.find(t => t.slug === dir.active)
  const inView = members.filter(m => !team || (team.kind === 'leadership' ? m.leader : m.team === team.slug))
  const found = search(inView, dir.text, m => `${m.name} ${m.title ?? ''} ${m.sector} ${m.leader ? LEADERSHIP_TEAM : ''}`)
  const leaders = found.filter(m => m.leader)
  const others = found.filter(m => !m.leader)

  const leaderCards = leaders.length > 0 && <ul className="leader-grid">{leaders.map(m => <LeaderCard key={m.id} m={m} href={`/members/${m.team}/${m.id}`} />)}</ul>
  const memberCards = others.length > 0 && <ul className="person-grid">{others.map(m => <MemberCard key={m.id} m={m} href={`/members/${m.team}/${m.id}`} />)}</ul>

  return (
    <Directory dir={dir} search="Search name, title or sector" filterBy="Team" found={found.length > 0}>
      {team ? (
        <section className="directory-section">
          <h2>{dir.label}</h2>
          {leaderCards}
          {memberCards}
        </section>
      ) : (
        <>
          {leaderCards && <section className="directory-section"><h2>{LEADERSHIP_TEAM}</h2>{leaderCards}</section>}
          {memberCards && <section className="directory-section"><h2>Members</h2>{memberCards}</section>}
        </>
      )}
    </Directory>
  )
}
