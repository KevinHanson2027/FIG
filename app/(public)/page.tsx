import Link from 'next/link'
import { getPlacements, getPublicHoldings } from '@/lib/data'
import { getPageText } from '@/lib/getPageContent'
import { Carousel } from '@/components/public/Carousel'
import { HoldingTiles } from '@/components/public/Holdings'
import { PlacementTile } from '@/components/public/PlacementTile'

export const metadata = { title: 'Home' }

/** Slides in each carousel, and how many people or stocks are on one. */
const SLIDES = 4
const PEOPLE = 2
const STOCKS = 6

/** Slides with a random few, so every visit shows others and everyone gets a turn. */
function randomSlides<T>(list: T[], perSlide: number): T[][] {
  const mixed = list.map(item => ({ item, order: Math.random() })).sort((a, b) => a.order - b.order).map(x => x.item)
  return Array.from({ length: SLIDES }, (_, i) => mixed.slice(i * perSlide, (i + 1) * perSlide)).filter(slide => slide.length > 0)
}

export default async function HomePage() {
  const [c, placements, holdings] = await Promise.all([getPageText('home'), getPlacements(), getPublicHoldings()])
  const people = randomSlides(placements.filter(p => p.headshot_url), PEOPLE)
  const stocks = randomSlides(holdings.filter(h => h.ticker && h.asset_type === 'equity'), STOCKS)

  return (
    <>
      <section className="hero hero-reporting-style">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={c('hero_image', '/Website Assets/Home/Dolan.jpeg')} alt="Fairfield University Campus" />
        <div className="hero-content">
          <h1>{c('hero_title', 'Fairfield Investment Group')}</h1>
          <Link href={c('hero_btn_url', '/about')} className="btn">
            {c('hero_btn_text', 'Learn More')}
          </Link>
        </div>
      </section>

      <section id="history" className="history-section">
        <div className="history-content">
          <h2>{c('history_title')}</h2>
          <p>{c('history_text')}</p>
        </div>
      </section>

      <section className="facts-section">
        <h2>Facts &amp; Figures</h2>
        <div className="facts-grid">
          {[
            { v: c('stat_1_value', '$230K+'), l: c('stat_1_label', 'Assets Under Management') },
            { v: c('stat_2_value', '60+'),    l: c('stat_2_label', 'Active Members') },
            { v: c('stat_3_value', '8'),      l: c('stat_3_label', 'Investment Sectors') },
          ].map(s => (
            <div key={s.l} className="fact-box">
              <h3>{s.v}</h3>
              <p>{s.l}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="info-section">
        <div className="info-content">
          <div className="info-text">
            <h2>{c('about_title', 'About FIG')}</h2>
            <p>{c('about_text', "Discover the Fairfield Investment Group's mission, history, and vision.")}</p>
            <Link href="/about" className="btn">{c('about_btn', 'Learn More')}</Link>
          </div>
          <div className="info-image">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={c('about_image', '/Website Assets/Home/IEX Trip.jpeg')} alt="About FIG" />
          </div>
        </div>
      </section>

      <section className="info-section alt-bg">
        <div className="info-content reverse">
          <div className="info-text">
            <h2>{c('placements_title')}</h2>
            <p>{c('placements_text')}</p>
            <Link href="/placements" className="btn">{c('placements_btn')}</Link>
          </div>
          {people.length > 0 && (
            <Carousel label="Some of our placements" slides={people.map((slide, i) => (
              <ul key={i} className="person-grid">{slide.map(p => <PlacementTile key={p.id} p={p} photos />)}</ul>
            ))} />
          )}
        </div>
      </section>

      <section className="info-section">
        <div className="info-content">
          <div className="info-text">
            <h2>{c('holdings_title', 'Our Holdings')}</h2>
            <p>{c('holdings_text', 'See exactly how the Fairfield Investment Group manages its real-capital portfolio.')}</p>
            <Link href="/holdings" className="btn">{c('holdings_btn', 'View Holdings')}</Link>
          </div>
          {stocks.length > 0 && <Carousel label="Some of our holdings" slides={stocks.map((slide, i) => <HoldingTiles key={i} stocks={slide} />)} />}
        </div>
      </section>

      <section className="info-section alt-bg">
        <div className="info-content reverse">
          <div className="info-text">
            <h2>{c('resources_title', 'Resources')}</h2>
            <p>{c('resources_text', 'Access a curated vault of exclusive materials.')}</p>
            <Link href="/resources" className="btn">{c('resources_btn', 'Explore Resources')}</Link>
          </div>
          <div className="info-image">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={c('resources_image', '/Website Assets/Home/Alumni Panel.jpeg')} alt="Resources" />
          </div>
        </div>
      </section>

      <section className="info-section">
        <div className="info-content">
          <div className="info-text">
            <h2>{c('getinvolved_title', 'Get Involved')}</h2>
            <p>{c('getinvolved_text', 'Ready to take your passion for finance to the next level?')}</p>
            <Link href="/get-involved" className="btn">{c('getinvolved_btn', 'Join Us')}</Link>
          </div>
          <div className="info-image">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={c('getinvolved_image', '/Website Assets/Home/IEX Trip (2).jpeg')} alt="Get Involved" />
          </div>
        </div>
      </section>
    </>
  )
}
