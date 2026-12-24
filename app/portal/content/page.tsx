import { isArchived } from '@/lib/archive'
import { requireMember } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { PAGES, PPG_PAGES } from '@/lib/cms'
import type { Placement, PublicPlacement, Report } from '@/lib/types'
import { NoAccess, PageHeader, Tabs } from '@/components/portal/ui'
import { AdminTabs } from '../admin/AdminTabs'
import PageEditor from './PageEditor'
import PlacementsManager, { type RosterPerson } from './PlacementsManager'
import ReportsManager from './ReportsManager'

export const metadata = { title: 'Website Content' }

export default async function ContentPage({ searchParams }: { searchParams: { tab?: string; page?: string } }) {
  const { access } = await requireMember()
  if (!access.canEditContent) return <NoAccess what={isArchived('marketing') ? 'Website Content is for the co-presidents.' : 'Website Content is for the Marketing team and co-presidents.'} />

  const editable = access.canEditAllPages ? PAGES : PAGES.filter(p => PPG_PAGES.includes(p.slug))
  const tabs = [
    { id: 'pages', label: 'Pages' },
    ...(access.canEditAllPages ? [{ id: 'placements', label: 'Placements' }] : []),
    { id: 'reports', label: 'Reports' },
  ]
  const tab = tabs.find(t => t.id === searchParams.tab)?.id ?? 'pages'
  const supabase = await createClient()

  let body: React.ReactNode
  if (tab === 'pages') {
    const page = editable.find(p => p.slug === searchParams.page) ?? editable[0]
    const { data } = await supabase.from('page_content').select('content, updated_at').eq('page_slug', page.slug).maybeSingle()
    body = (
      <PageEditor
        key={page.slug}
        pages={editable.map(p => ({ slug: p.slug, name: p.name }))}
        slug={page.slug}
        saved={(data?.content as Record<string, string>) ?? {}}
        updatedAt={data?.updated_at ?? null}
      />
    )
  } else if (tab === 'placements') {
    const [entries, cards, roster] = await Promise.all([
      supabase.from('placements').select('*'),
      supabase.rpc('public_placements'),
      supabase.from('members_directory').select('id, name, title, class_year, status, headshot_url, linkedin_url').in('status', ['active', 'alumni']).order('name'),
    ])
    body = (
      <PlacementsManager
        placements={(entries.data ?? []) as Placement[]}
        cards={(cards.data ?? []) as PublicPlacement[]}
        roster={(roster.data ?? []) as RosterPerson[]}
        ready={!cards.error}
      />
    )
  } else {
    const { data } = await supabase.from('reports').select('*').order('period_date', { ascending: false, nullsFirst: false }).order('created_at', { ascending: false })
    body = <ReportsManager reports={(data ?? []) as Report[]} />
  }

  return (
    <>
      <PageHeader title={access.isAdmin ? 'Control Panel' : 'Website Content'} description="Edit the text, links and images on the public website, keep the placements list current, and publish reports. Changes go live as soon as you save." />
      {access.isAdmin && <AdminTabs active="website" />}
      <Tabs basePath="/portal/content" active={tab} tabs={tabs} />
      {body}
    </>
  )
}
