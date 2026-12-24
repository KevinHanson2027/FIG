// The people on the public Members page, and who is on the Executive
// Leadership Team. Safe in the browser (no server imports).
import type { Sector } from '@/lib/types'

export type PublicMember = {
  id: string
  name: string
  title: string | null
  email: string | null
  linkedin_url: string | null
  bio: string | null
  headshot_url: string | null
}

/** What a card shows. The bio is only read on the person's own page. */
export type MemberCardInfo = Omit<PublicMember, 'bio'>

/** Someone on the Members page. `team` is their sector's web address. */
export type ListedMember = MemberCardInfo & { sector: string; team: string; leader: boolean }

export const LEADERSHIP_TEAM = 'Executive Leadership Team'

/** Stands in for a missing headshot. */
export const FIG_PLACEHOLDER = '/Website Assets/Logos/FIG Logo.png'

/** The titles FIG's Constitution puts on the Executive Leadership Team. */
const LEADER_TITLE = /president|portfolio manager|chief investment officer|head of|director of|investor relations manager/i

/** Whether someone gets the leadership card. Everyone in a leadership team
 *  does (the co-presidents' Executive Board), whatever their title. */
export function isLeader(title: string | null, team: Pick<Sector, 'kind'> | undefined) {
  return team?.kind === 'leadership' || LEADER_TITLE.test(title ?? '')
}
