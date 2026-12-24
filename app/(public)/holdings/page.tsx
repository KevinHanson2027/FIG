import type { Metadata } from 'next'
import { getPublicHoldings } from '@/lib/data'
import { getPageText } from '@/lib/getPageContent'
import { createClient } from '@/lib/supabase/server'
import { getQuotes } from '@/lib/market'
import { academicYear } from '@/lib/format'
import type { Quote, Report } from '@/lib/types'
import { HoldingsTable } from '@/components/public/Holdings'

export const metadata: Metadata = { title: 'Holdings' }

/** How long the page waits for prices. After that it opens without them, and
 *  the table fills them in when they arrive. */
const PRICE_WAIT = 3_000

export default async function HoldingsPage() {
  const supabase = await createClient()
  const [c, holdings, reportsRes] = await Promise.all([
    getPageText('holdings'),
    getPublicHoldings(),
    supabase.from('reports').select('*').eq('is_published', true).order('period_date', { ascending: false, nullsFirst: false }),
  ])
  const quotes = await Promise.race([
    getQuotes(holdings.map(h => h.ticker)),
    new Promise<Record<string, Quote>>(resolve => setTimeout(resolve, PRICE_WAIT, {})),
  ])

  // Published reports, by academic year (Aug–Jul), newest first.
  const reports = (reportsRes.data ?? []) as Report[]
  const reportYears = new Map<string, Report[]>()
  for (const r of reports) {
    const key = r.period_date ? academicYear(r.period_date) : 'Other'
    reportYears.set(key, [...(reportYears.get(key) ?? []), r])
  }

  return (
    <>
      <section className="holdings-hero">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={c('hero_image')} alt="FIG Portfolio Holdings" />
        <div className="holdings-hero-content">
          <h1>{c('hero_title')}</h1>
        </div>
      </section>

      <section className="holdings-section">
        <h2>{c('table_title')}</h2>
        {holdings.length > 0
          ? <HoldingsTable holdings={holdings} quotes={quotes} />
          : <p>Our holdings are being updated. Please check back soon.</p>}
      </section>

      {reports.length > 0 && (
        <section id="reports" className="holdings-reports">
          <h2>{c('reports_title')}</h2>
          {[...reportYears.entries()].map(([year, list]) => (
            <div key={year} className="reporting-group">
              {reportYears.size > 1 && <h3 className="reporting-year">{year === 'Other' ? 'More reports' : `${year} academic year`}</h3>}
              <div className="reporting-grid">
                {list.map(r => (
                  <a key={r.id} className="report-btn" href={r.file_url} target="_blank" rel="noopener noreferrer" title={r.summary ?? undefined}>
                    {r.title}
                  </a>
                ))}
              </div>
            </div>
          ))}
        </section>
      )}
    </>
  )
}
