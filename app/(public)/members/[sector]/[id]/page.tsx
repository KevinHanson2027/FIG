import type { Metadata } from 'next'
import Link from 'next/link'
import { cache } from 'react'
import { isTeamArchived } from '@/lib/archive'
import type { PublicMember } from '@/lib/members'
import { createClient } from '@/lib/supabase/server'
import { MemberBio } from '@/components/public/MemberProfile'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const getMember = cache(async (id: string) => {
  if (!UUID.test(id)) return null
  const supabase = await createClient()
  const { data } = await supabase.from('members_directory').select('id, name, title, email, linkedin_url, bio, headshot_url, sector')
    .eq('id', id).eq('status', 'active').eq('is_public', true).maybeSingle()
  const member = data as (PublicMember & { sector: string }) | null
  return member && !isTeamArchived(member.sector) ? member : null
})

export async function generateMetadata({ params }: { params: { id: string } }): Promise<Metadata> {
  const member = await getMember(params.id)
  return { title: member?.name ?? 'Member Bio', description: member?.title ?? undefined }
}

export default async function MemberBioPage({ params }: { params: { id: string } }) {
  const member = await getMember(params.id)
  if (!member) {
    return (
      <div style={{ textAlign: 'center', padding: '6rem 2rem' }}>
        <h1 style={{ color: '#C8102E', fontSize: '1.5rem', marginBottom: '1rem' }}>Member not found</h1>
        <Link href="/members" className="btn">See all members</Link>
      </div>
    )
  }
  return <MemberBio m={member} />
}
