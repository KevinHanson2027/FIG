// The companies on the Placements page, with their website and logo. The logos
// are saved in public/logos (96 × 96 px .webp files). To add one, save the file
// in public/logos/companies and add a line here. A company that isn't listed
// gets the website typed with the placement and that website's own icon.
type Company = { name: string; site: string; logo: string; also?: string[] }

const COMPANIES: Company[] = [
  { name: '9091 Sports Agency', site: 'https://www.ninetyninetyonesportsagency.com', logo: 'companies/9091-sports' },
  { name: 'Alterra Property Group', site: 'https://alterraproperty.com', logo: 'companies/alterra' },
  { name: 'American Express', site: 'https://www.americanexpress.com', logo: 'AXP', also: ['Amex'] },
  { name: 'Arax Advisory Partners', site: 'https://araxadvisorypartners.com', logo: 'companies/arax' },
  { name: 'Bank of America', site: 'https://www.bankofamerica.com', logo: 'BAC', also: ['BofA', 'BofA Securities'] },
  { name: 'BDO', site: 'https://www.bdo.com', logo: 'companies/bdo', also: ['BDO USA'] },
  { name: 'BNP Paribas', site: 'https://usa.bnpparibas/en/', logo: 'companies/bnp-paribas' },
  { name: 'Canaccord Genuity', site: 'https://www.canaccordgenuity.com', logo: 'companies/canaccord' },
  { name: 'Churchill Asset Management', site: 'https://www.churchillam.com', logo: 'companies/churchill' },
  { name: "Clean N' Go Powerwashing", site: 'https://cleanandgopowerwashing.com', logo: 'companies/clean-n-go' },
  { name: 'Deloitte', site: 'https://www.deloitte.com', logo: 'companies/deloitte' },
  { name: 'Equitable Advisors', site: 'https://equitableadvisors.com', logo: 'companies/equitable' },
  { name: 'EY', site: 'https://www.ey.com', logo: 'companies/ey', also: ['Ernst & Young'] },
  { name: 'Finario', site: 'https://www.finario.com', logo: 'companies/finario' },
  { name: 'Forvis Mazars', site: 'https://www.forvismazars.us', logo: 'companies/forvis-mazars' },
  { name: 'Foundations Financial Partners', site: 'https://www.foundationsfinancial.com', logo: 'companies/foundations' },
  { name: 'Gemspring Capital', site: 'https://www.gemspring.com', logo: 'companies/gemspring', also: ['Gemspring'] },
  { name: 'Goldman Sachs', site: 'https://www.goldmansachs.com', logo: 'GS' },
  { name: 'Goldman Sachs Ayco', site: 'https://www.goldmansachs.com/what-we-do/ayco', logo: 'GS', also: ['Ayco'] },
  { name: 'GreenIRR', site: 'https://www.greenirr.com', logo: 'companies/greenirr' },
  { name: 'Hudson Valley Economic Development Corporation', site: 'https://www.hvedc.com', logo: 'companies/hvedc', also: ['HVEDC'] },
  { name: 'J.P. Morgan', site: 'https://www.jpmorgan.com', logo: 'JPM', also: ['JPMorgan Chase'] },
  { name: 'JLL', site: 'https://www.jll.com', logo: 'JLL', also: ['Jones Lang LaSalle'] },
  { name: 'Jordan Park Group', site: 'https://jordanpark.com', logo: 'companies/jordan-park', also: ['Jordan Park'] },
  { name: 'Knopman Marks', site: 'https://knopman.com', logo: 'companies/knopman', also: ['Knopman Marks Financial Training'] },
  { name: 'KPMG', site: 'https://kpmg.com/us/en.html', logo: 'companies/kpmg' },
  { name: 'Kroll', site: 'https://www.kroll.com', logo: 'companies/kroll' },
  { name: 'Mastercard', site: 'https://www.mastercard.com', logo: 'MA' },
  { name: 'MONECO Advisors', site: 'https://monecoadvisors.com', logo: 'companies/moneco' },
  { name: 'Morgan Stanley', site: 'https://www.morganstanley.com', logo: 'MS' },
  { name: 'Northwestern Mutual', site: 'https://www.northwesternmutual.com', logo: 'companies/northwestern-mutual' },
  { name: 'Oppenheimer', site: 'https://www.oppenheimer.com', logo: 'companies/oppenheimer', also: ['Oppenheimer & Co.'] },
  { name: 'PGIM Investments', site: 'https://www.pgim.com/investments', logo: 'companies/pgim', also: ['PGIM'] },
  { name: 'Piper Sandler', site: 'https://www.pipersandler.com', logo: 'companies/piper-sandler' },
  { name: 'Principal Financial Group', site: 'https://www.principal.com', logo: 'companies/principal', also: ['Principal'] },
  { name: 'PwC', site: 'https://www.pwc.com', logo: 'companies/pwc', also: ['PricewaterhouseCoopers'] },
  { name: 'RBC', site: 'https://www.rbc.com', logo: 'companies/rbc', also: ['Royal Bank of Canada', 'RBC Capital Markets'] },
  { name: 'REX Financial', site: 'https://www.rexshares.com', logo: 'companies/rex', also: ['REX Shares'] },
  { name: 'Santander', site: 'https://www.santander.com', logo: 'companies/santander' },
  { name: 'TJX', site: 'https://www.tjx.com', logo: 'TJX', also: ['The TJX Companies', 'TJX Companies'] },
  { name: 'UBS', site: 'https://www.ubs.com', logo: 'companies/ubs' },
  { name: 'VanEck', site: 'https://www.vaneck.com', logo: 'companies/vaneck' },
]

/** "J.P. Morgan", "JP Morgan" and "JPMorgan" are the same company. */
const companyKey = (name: string) => name.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]/g, '')
const BY_KEY = new Map(COMPANIES.flatMap(c => [c.name, ...(c.also ?? [])].map(n => [companyKey(n), c] as const)))

/** A public website's name, such as www.blackstone.com. */
export const SITE_NAME = /^(?=.{4,120}$)([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i

/** A web address someone typed, as a full link: "blackstone.com" becomes
 *  "https://blackstone.com". Null when it isn't a website address. */
export function websiteUrl(typed: string | null | undefined): string | null {
  const text = (typed ?? '').trim()
  if (!text || /\s/.test(text)) return null
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`)
    return /^https?:$/.test(url.protocol) && SITE_NAME.test(url.hostname) ? url.href.replace(/\/$/, '') : null
  } catch {
    return null
  }
}

export const isKnownCompany = (name: string) => BY_KEY.has(companyKey(name))

export function sameCompany(a: string, b: string) {
  const [x, y] = [companyKey(a), companyKey(b)]
  return x === y || (BY_KEY.has(x) && BY_KEY.get(x) === BY_KEY.get(y))
}

/** Every name a company goes by, so searching "BofA" finds Bank of America. */
export function companyNames(name: string) {
  const known = BY_KEY.get(companyKey(name))
  return [name, known?.name, ...(known?.also ?? [])].join(' ')
}

/** Where a company's name and logo link to, and the logo itself. */
export function companyInfo(name: string, website?: string | null): { site: string | null; logo: string | null } {
  const known = BY_KEY.get(companyKey(name))
  const site = websiteUrl(website) ?? known?.site ?? null
  if (known) return { site, logo: `/logos/${known.logo}.webp` }
  return { site, logo: site ? `/api/logo/${new URL(site).hostname}` : null }
}
