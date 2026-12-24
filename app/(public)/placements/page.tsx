import type { Metadata } from 'next'
import Link from 'next/link'
import { getPlacements } from '@/lib/data'
import { getPageText } from '@/lib/getPageContent'
import { PlacementsDirectory } from '@/components/public/PlacementsDirectory'

export const metadata: Metadata = {
  title: 'Placements',
  description: 'Where Fairfield Investment Group members and alumni work and intern, class by class.',
}

export default async function PlacementsPage() {
  const [c, list] = await Promise.all([getPageText('placements'), getPlacements()])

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

      <section className="placements-intro">
        <h2>{c('intro_title')}</h2>
        <p>{c('intro_text')}</p>
      </section>

      {list.length > 0
        ? <PlacementsDirectory placements={list} />
        : <p className="directory-none">Placements are coming soon.</p>}

      <section className="placements-cta">
        <h2>{c('cta_title')}</h2>
        <Link href="/get-involved" className="btn">{c('cta_btn')}</Link>
      </section>
    </>
  )
}
