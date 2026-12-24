import type { Metadata } from 'next'
import { paragraphsOf } from '@/lib/format'
import { getPageText } from '@/lib/getPageContent'

export const metadata: Metadata = {
  title: 'History, Mission, & Values',
  description: 'How the Fairfield Investment Group started in 2005, what it does for its members, and the values it runs on.',
}

export default async function HistoryPage() {
  const c = await getPageText('history')

  return (
    <>
      <section className="page-hero">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={c('hero_image')} alt="" />
        <div className="page-hero-content">
          <h1>{c('hero_title')}</h1>
          <p>{c('hero_subtitle')}</p>
        </div>
      </section>

      <section className="about-intro">
        <div className="about-content">
          <div className="about-text history-text">
            <h2>{c('history_title')}</h2>
            {paragraphsOf(c('history_text')).map((p, i) => <p key={i}>{p}</p>)}
          </div>
          <div className="about-image">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={c('history_image')} alt="Fairfield Investment Group members" />
          </div>
        </div>
      </section>

      <section className="history-section">
        <div className="history-content">
          <h2>{c('mission_title')}</h2>
          <p className="mission-statement">{c('mission_statement')}</p>
          <p>{c('mission_text')}</p>
        </div>
      </section>

      <section className="values-section">
        <h2>{c('values_title')}</h2>
        <div className="group-grid">
          {[1, 2, 3].map(n => (
            <div key={n} className="group-card">
              <h3>{c(`value${n}_title`)}</h3>
              <p>{c(`value${n}_text`)}</p>
            </div>
          ))}
        </div>
      </section>
    </>
  )
}
