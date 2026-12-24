import type { Metadata } from 'next'
import Link from 'next/link'
import { getPageText } from '@/lib/getPageContent'
import { getSettings } from '@/lib/data'

export const metadata: Metadata = { title: 'Get Involved' }

export default async function GetInvolvedPage() {
  const [c, settings] = await Promise.all([getPageText('get-involved'), getSettings()])
  // Recruiting sets the application form link in the portal; blank = the
  // built-in /apply form, shown only while applications are open.
  const applyUrl = settings.recruiting.form_url?.trim() || (settings.recruiting.applications_open ? '/apply' : '')

  const appSteps = c('app_steps').split('\n').filter(Boolean)
  const offerItems = c('offer_items').split('\n').filter(Boolean)

  return (
    <>
      <section className="hero small-hero">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={c('hero_image')} alt="Get Involved" />
        <div className="hero-content">
          <h1>{c('hero_title')}</h1>
          <p>{c('hero_subtitle')}</p>
        </div>
      </section>

      <section className="info-section">
        <div className="info-content">
          <div className="info-text">
            <h2>{c('recruit_title')}</h2>
            <p>{c('recruit_text')}</p>
          </div>
          <div className="info-image">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={c('recruit_image')} alt="FIG Recruitment" />
          </div>
        </div>
      </section>

      <section className="info-section alt-bg">
        <div className="info-content reverse">
          <div className="info-text">
            <h2>{c('app_title')}</h2>
            <p>{c('app_text')}</p>
            <ul>
              {appSteps.map(step => <li key={step}>{step}</li>)}
            </ul>
          </div>
          <div className="info-image">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={c('app_image')} alt="Application Process" />
          </div>
        </div>
      </section>

      <section className="info-section">
        <div className="info-content">
          <div className="info-text">
            <h2>{c('offer_title')}</h2>
            <ul>
              {offerItems.map(item => <li key={item}>{item}</li>)}
            </ul>
          </div>
          <div className="info-image">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={c('offer_image')} alt="What We Offer" />
          </div>
        </div>
      </section>

      <section id="apply" className="section" style={{ maxWidth: '1200px', margin: '0 auto', padding: '4rem 2rem' }}>
        <div className="newsletter">
          <h3>{c('cta_title')}</h3>
          <p>{applyUrl ? 'Click Apply now to fill out our application.' : "Applications aren't open right now. Check back soon."}</p>
          <div className="newsletter-actions">
            {applyUrl.startsWith('/')
              ? <Link href={applyUrl} className="btn">Apply now</Link>
              : applyUrl && <a href={applyUrl} className="btn" target="_blank" rel="noopener noreferrer">Apply now</a>}
            <Link href="/resources" className="btn" style={{ backgroundColor: '#000' }}>
              View Resources
            </Link>
          </div>
        </div>
      </section>
    </>
  )
}
