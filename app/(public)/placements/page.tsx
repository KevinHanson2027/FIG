import type { Metadata } from 'next'
import Link from 'next/link'
import { getPageText } from '@/lib/getPageContent'
import { createClient } from '@/lib/supabase/server'
import { groupByClass, legacyPlacements } from '@/lib/placements'
import type { Placement } from '@/lib/types'

export const metadata: Metadata = {
  title: 'Placements',
  description: 'Where Fairfield Investment Group members and alumni work and intern, class by class.',
}

export default async function PlacementsPage() {
  const supabase = await createClient()
  const [c, { data, error }] = await Promise.all([
    getPageText('placements'),
    supabase.from('placements').select('id, name, class_year, role, company, sort_order'),
  ])
  // Until supabase/schema.sql (v7) has run there is no placements table:
  // show the Class of 2026 list the About page had.
  const list = error ? legacyPlacements() : (data ?? []) as Pick<Placement, 'id' | 'name' | 'class_year' | 'role' | 'company' | 'sort_order'>[]
  const classes = groupByClass(list)
  const firms = new Set(list.map(p => p.company.toLowerCase())).size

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
        {list.length > 0 && (
          <dl className="placements-stats">
            <div><dt>Placements</dt><dd>{list.length}</dd></div>
            <div><dt>Firms</dt><dd>{firms}</dd></div>
            <div><dt>{classes.length === 1 ? 'Class' : 'Classes'}</dt><dd>{classes.length}</dd></div>
          </dl>
        )}
      </section>

      <section className="placements-classes" aria-label="Placements by class">
        {classes.length === 0 ? (
          <p className="placements-empty">Placements are coming soon.</p>
        ) : classes.map(cls => (
          <div key={cls.year} className="placements-class">
            <h3>Class of {cls.year}</h3>
            <ul className="placements-grid">
              {cls.items.map(p => (
                <li key={p.id} className="placement-card">
                  <span className="placement-company">{p.company}</span>
                  <span className="placement-name">{p.name}</span>
                  <span className="placement-role">{p.role}</span>
                </li>
              ))}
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
