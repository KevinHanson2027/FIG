import { notFound, redirect } from 'next/navigation'
import { isTeamArchived } from '@/lib/archive'
import { getSectors } from '@/lib/data'

/** Every team used to have its own page. Those addresses now open the Members
 *  page with the team picked. */
export default async function OldTeamPage({ params }: { params: { sector: string } }) {
  if (isTeamArchived(params.sector)) redirect('/members')
  if (!(await getSectors()).some(s => s.slug === params.sector)) notFound()
  redirect(`/members?team=${params.sector}`)
}
