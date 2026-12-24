import type { Metadata } from 'next'
import Link from 'next/link'
import { getPageText } from '@/lib/getPageContent'
import { createClient } from '@/lib/supabase/server'
import { groupByClass, legacyPlacements, plainPlacement } from '@/lib/placements'
import type { PublicPlacement } from '@/lib/types'
import { PlacementTile } from '@/components/public/PlacementTile'

export const metadata: Metadata = {
  title: 'Placements',
  description: 'Where Fairfield Investment Group members and alumni work and intern, class by class.',
}

/** Everyone on the page. A database behind the code still shows a list: names
 *  and companies without photos before schema v9, and the Class of 2026 list
 *  the About page had before v7. */
async function getPlacements(): Promise<PublicPlacement[]> {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('public_placements')
  if (!error) return data as PublicPlacement[]
  const plain = await supabase.from('placements').select('id, name, class_year, role, company, sort_order')
  return plain.error ? legacyPlacements() : plain.data.map(plainPlacement)
}

export default async function PlacementsPage() {
  const [c, list] = await Promise.all([getPageText('placements'), getPlacements()])
  const classes = groupByClass(list)

  return (
    <>
      <section className="placements-hero">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={c('hero_image')} alt="Fairfield Investment Group members" />
        <div className="placements-hero-content">
          <h1>{c('hero_title')}</h1>
          <p>{c('hero_subtitle')}</p>
        </div>
      </section>

      <section className="placements-intro">
        <h2>{c('intro_title')}</h2>
        <p>{c('intro_text')}</p>
      </section>

      <section className="placements-classes" aria-label="Placements by class">
        {classes.length === 0 ? (
          <p className="placements-empty">Placements are coming soon.</p>
        ) : classes.map(cls => (
          <div key={cls.year} className="placements-class">
            <h3>Class of {cls.year}</h3>
            <ul className="placements-grid">
              {cls.items.map(p => <PlacementTile key={p.id} p={p} photos={cls.items.some(x => x.headshot_url)} />)}
            </ul>
          </div>
        ))}
      </section>

      <section className="about-placements placements-past">
        <h2>{c('past_title')}</h2>
        <p>{c('past_text')}</p>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={c('past_image')} alt="Logos of firms where FIG alumni have worked" />
      </section>

      <section className="placements-cta">
        <h2>{c('cta_title')}</h2>
        <Link href="/get-involved" className="btn">{c('cta_btn')}</Link>
      </section>
    </>
  )
}
