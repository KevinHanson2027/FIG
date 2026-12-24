import 'server-only'
// Which team a leader is looking at: co-presidents any of them, a PM their own.
import { cookies } from 'next/headers'
import { getSectors } from '@/lib/data'
import type { ActiveViewer } from '@/lib/auth'

/** The cookie that keeps the sector picked last, across Sector Workspace and Roster. */
export const REMEMBER_SECTOR = 'fig-sector'

export const rememberedSector = () => {
  try { return decodeURIComponent(cookies().get(REMEMBER_SECTOR)?.value ?? '') } catch { return '' }
}

export async function pickTeam({ access, member }: Pick<ActiveViewer, 'access' | 'member'>, asked?: string) {
  const sectors = await getSectors()
  const choices = access.isAdmin ? sectors.map(s => s.name) : access.pmSectors
  const team = [asked, rememberedSector(), member.sector].find(n => n && choices.includes(n)) ?? choices[0]
  return { sectors, choices, team }
}
