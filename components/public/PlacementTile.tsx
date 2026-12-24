// One person on the public Placements page: photo, name, FIG title, LinkedIn,
// and their company (which links to its website) with their role there.
import { ArrowUpRight } from 'lucide-react'
import { companyInfo } from '@/lib/companies'
import type { PublicPlacement } from '@/lib/types'
import { CompanyLogo } from '@/components/CompanyLogo'
import { Headshot } from './Headshot'
import { LinkedInLink } from './LinkedInLink'

/** `photos` is off for a class where nobody has one, so it isn't a wall of FIG
 *  logos. `priority` loads the photo first, for people at the top of a page. */
export function PlacementTile({ p, photos, priority }: { p: PublicPlacement; photos: boolean; priority?: boolean }) {
  const { site, logo } = companyInfo(p.company, p.company_url)
  const words = p.company.trim().split(/\s+/)
  const lastWord = words.pop()
  const firm = (
    <>
      <CompanyLogo src={logo} name={p.company} />
      <span>
        {/* The arrow stays on the same line as the last word. */}
        <span className="placement-company">{words.map(w => `${w} `)}<span>{lastWord}{site && <ArrowUpRight size={14} aria-hidden />}</span></span>
        <span className="placement-role">{p.role}</span>
      </span>
    </>
  )
  return (
    <li className={photos ? 'person-card' : 'person-card no-photo'}>
      {photos && (
        <div className="person-photo">
          <Headshot src={p.headshot_url} name={p.name} sizes="(max-width: 600px) 112px, 280px" priority={priority} />
        </div>
      )}
      <div className="person-who">
        <div>
          <h3 className="person-name">{p.name}</h3>
          {p.title && <p className="person-title">{p.title}</p>}
        </div>
        <LinkedInLink url={p.linkedin_url} name={p.name} />
      </div>
      {site
        ? <a href={site} target="_blank" rel="noopener noreferrer" className="placement-firm">{firm}</a>
        : <div className="placement-firm">{firm}</div>}
    </li>
  )
}
