import { requireMember } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { getSectors } from '@/lib/data'
import { audienceOptions } from '@/lib/audience'
import { isAudienceArchived } from '@/lib/archive'
import type { Resource } from '@/lib/types'
import { Card, PageHeader } from '@/components/portal/ui'
import { ResourceLibrary } from '@/components/portal/ResourceLibrary'
import { SectorTabs } from '@/components/portal/SectionTabs'

export const metadata = { title: 'Resources' }

/** Research sites that are free for the main features. */
const RESEARCH: [name: string, url: string, about: string][] = [
  ['StockAnalysis', 'https://stockanalysis.com/', 'Financials, earnings and forecasts for any company'],
  ['TIKR Terminal', 'https://tikr.com/', 'Ten years of financial statements, much like Capital IQ'],
  ['SEC EDGAR', 'https://www.sec.gov/cgi-bin/browse-edgar', 'Company filings: 10-K, 10-Q, 8-K and proxies'],
  ['Finviz', 'https://finviz.com/', 'Stock screener, S&P 500 heatmap and the day’s movers'],
  ['Koyfin', 'https://www.koyfin.com/', 'Charts, market dashboards and a screener'],
  ['Macrotrends', 'https://www.macrotrends.net/', 'Company and economic charts going back decades'],
  ['Damodaran (NYU)', 'https://pages.stern.nyu.edu/~adamodar/', 'Betas, risk premiums and multiples by industry'],
  ['FRED', 'https://fred.stlouisfed.org/', 'Economic data from the St. Louis Fed'],
  ['Portfolio Visualizer', 'https://www.portfoliovisualizer.com/', 'Backtests, factor analysis and simulations'],
  ['Simply Wall St', 'https://simplywall.st/', 'A picture of a company’s value, growth and health'],
  ['Earnings Whispers', 'https://www.earningswhispers.com/', 'Earnings calendar and what analysts expect'],
  ['OpenInsider', 'https://openinsider.com/', 'What company insiders are buying and selling'],
  ['Barchart Options', 'https://www.barchart.com/options', 'Options activity and implied volatility'],
  ['Unusual Whales', 'https://unusualwhales.com/', 'Options flow and trades by members of Congress'],
]

export default async function ResourcesPage() {
  const { member, access } = await requireMember()
  const supabase = await createClient()
  const [{ data }, sectors] = await Promise.all([
    supabase.from('resources').select('*, uploader:members_directory(name)').order('created_at', { ascending: false }),
    getSectors(),
  ])
  const resources = ((data ?? []) as (Resource & { uploader: { name: string } | null })[]).filter(r => !isAudienceArchived(r)).map(r => ({ ...r, uploader: r.uploader?.name ?? null }))

  return (
    <>
      <PageHeader title="Sector Workspace" description="Templates, models, guides and links shared with you. You only see what's meant for your sector and roles." />
      <SectorTabs active="resources" memberId={member.id} access={access} />
      <ResourceLibrary
        resources={resources}
        uploadOptions={access.canUploadResources ? audienceOptions(access, sectors.map(s => s.name)) : []}
        viewerId={member.id}
        isAdmin={access.isAdmin}
        title="Shared files & links"
      />
      <Card title="Free research tools" className="research" tight>
        <ul>
          {RESEARCH.map(([name, url, about]) => (
            <li key={url}><a href={url} target="_blank" rel="noopener noreferrer"><strong>{name}</strong><span>{about}</span></a></li>
          ))}
        </ul>
      </Card>
    </>
  )
}
