import type { Metadata } from 'next'
import Link from 'next/link'
import { isArchived } from '@/lib/archive'
import { getPageText } from '@/lib/getPageContent'

export const metadata: Metadata = { title: 'About Us' }

export default async function AboutPage() {
  const c = await getPageText('about')

  return (
    <>
      <section className="about-hero">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={c('hero_image')} alt="Fairfield Investment Group - About" />
        <div className="about-hero-content">
          <h1>{c('hero_title')}</h1>
          <p>{c('hero_subtitle')}</p>
        </div>
      </section>

      <section className="about-intro">
        <div className="about-content">
          <div className="about-text">
            <h2>{c('about_title')}</h2>
            <p>{c('about_p1')}</p>
            <p>{c('about_p2')}</p>
            <p>{c('about_p3')}</p>
            <Link href="/about/history" className="btn">{c('history_btn')}</Link>
          </div>
          <div className="about-image">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={c('about_image')} alt="FIG Group" />
          </div>
        </div>
      </section>

      <section className="about-group">
        <h2>About the Group</h2>
        <div className="group-grid">
          {(isArchived('ppg') ? [2, 3] : [1, 2, 3]).map(n => ({ img: c(`card${n}_image`), title: c(`card${n}_title`), text: c(`card${n}_text`) })).map(card => (
            <div key={card.title} className="group-card">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={card.img} alt={card.title} />
              <h3>{card.title}</h3>
              <p>{card.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* The full list lives on the Placements page. */}
      <section className="about-placements">
        <h2>{c('placements_title')}</h2>
        <p>{c('placements_text')}</p>
        <Link href="/placements" className="btn">{c('placements_btn')}</Link>
      </section>
    </>
  )
}
