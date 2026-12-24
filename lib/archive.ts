// Areas that are put away for now. Nothing is deleted: the people, roles,
// files, meetings, gifts and settings stay in the database. They just aren't
// shown or offered anywhere, and the database ignores the roles too.
// To bring an area back, delete its line in ARCHIVED and deploy, and take its
// roles out of the list in has_role() in supabase/schema.sql and run that.
import type { Audience, Role } from '@/lib/types'

export type Area = 'marketing' | 'ppg' | 'donors' | 'recruiting role'

export const ARCHIVED: readonly Area[] = [
  'marketing', // the Marketing team, its members on the website and its role
  'ppg',       // the Portfolio Performance Group: its page, meetings, files and roles
  'donors',    // Donor Relations: its page, role and giving policy
  'recruiting role', // only the role: Recruiting itself is the co-presidents'
]

export const isArchived = (area: Area) => ARCHIVED.includes(area)

const ROLE_AREA: Partial<Record<Role, Area>> = {
  marketing: 'marketing',
  ppg_member: 'ppg',
  ppg_manager: 'ppg',
  donor_relations: 'donors',
  recruiting: 'recruiting role',
}

/** Roles of an archived area give nothing and aren't listed. */
export function isRoleArchived(role: Role) {
  const area = ROLE_AREA[role]
  return area !== undefined && isArchived(area)
}

/** A team (sector) by its web address or its name: "marketing" or "Marketing". */
export function isTeamArchived(slugOrName: string | null | undefined) {
  return slugOrName?.trim().toLowerCase() === 'marketing' && isArchived('marketing')
}

/** Announcements and files shared only with an archived area. */
export function isAudienceArchived({ audience, sector }: { audience: Audience; sector: string | null }) {
  return audience === 'ppg' ? isArchived('ppg') : audience === 'sector' && isTeamArchived(sector)
}

/** Choices for a picker, keeping the ones already saved even when their team is archived. */
export function withSaved(names: string[], ...saved: (string | null | undefined)[]) {
  return [...new Set([...names, ...saved.filter((s): s is string => Boolean(s))])]
}
