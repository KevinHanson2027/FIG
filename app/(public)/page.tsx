import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { getPlacements, getPublicHoldings } from '@/lib/data'
import { getPageText } from '@/lib/getPageContent'
import { Carousel, type Slide } from '@/components/public/Carousel'
import { HoldingTiles } from '@/components/public/Holdings'
import { PlacementTile } from '@/components/public/PlacementTile'

export const metadata = { title: 'Home' }

/** The panel at the top: slides of each kind, and how many people and stocks are on one. */
const SLIDES = 3
const PEOPLE = 3
const STOCKS = 9

/** In a new random order, so every visit shows a different few and everyone gets a turn. */
function shuffled<T>(list: T[]): T[] {
  return list.map(item => ({ item, order: Math.random() })).sort((a, b) => a.order - b.order).map(x => x.item)
}

export default async function HomePage() {
  const [c, placements, holdings] = await Promise.all([getPageText('home'), getPlacements(), getPublicHoldings()])

  const people = shuffled(placements.filter(p => p.headshot_url))
  const stocks = shuffled(holdings.filter(h => h.ticker && h.asset_type === 'equity'))
  const slide = (title: string, href: string, what: string, children: React.ReactNode): Slide => ({
    title,
    body: (
      <>
        <div className="carousel-head"><h2>{title}</h2><Link href={href} aria-label={`See all ${what}`}>See all <ArrowRight size={16} aria-hidden /></Link></div>
        {children}
      </>
    ),
  })
  const slides: Slide[] = []
  for (let i = 0; i < SLIDES; i++) {
    const three = people.slice(i * PEOPLE, (i + 1) * PEOPLE)
    const nine = stocks.slice(i * STOCKS, (i + 1) * STOCKS)
    if (three.length) slides.push(slide(c('hero_placements'), '/placements', 'placements', <ul className="person-grid">{three.map(p => <PlacementTile key={p.id} p={p} photos priority={i === 0} />)}</ul>))
    if (nine.length) slides.push(slide(c('hero_holdings'), '/holdings', 'holdings', <HoldingTiles stocks={nine} />))
  }

  return (
    <>
      <section className="home-hero">
        <div className="home-hero-inner">
          <div className="home-hero-title">
            <h1>{c('hero_title')}</h1>
            <Link href={c('hero_btn_url')} className="btn">{c('hero_btn_text')}</Link>
          </div>
          {slides.length > 0 && <Carousel label="Our placements and holdings" slides={slides} />}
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
          <div className="info-image">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={c('placements_image')} alt="Firms where FIG members and alumni work" />
          </div>
        </div>
      </section>

      <section className="info-section">
        <div className="info-content">
          <div className="info-text">
            <h2>{c('holdings_title', 'Our Holdings')}</h2>
            <p>{c('holdings_text', 'See exactly how the Fairfield Investment Group manages its real-capital portfolio.')}</p>
            <Link href="/holdings" className="btn">{c('holdings_btn', 'View Holdings')}</Link>
          </div>
          <div className="info-image">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={c('holdings_image', '/Website Assets/Home/Fairfield University Campus Home Background.png')} alt="Holdings" />
          </div>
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
