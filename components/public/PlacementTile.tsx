// One person on the public Placements page: photo, name, FIG title, LinkedIn,
// and their company (which links to its website) with their role there.
import { ArrowUpRight } from 'lucide-react'
import { companyInfo } from '@/lib/companies'
import type { PublicPlacement } from '@/lib/types'
import { CompanyLogo } from '@/components/CompanyLogo'
import { Headshot } from './Headshot'

const isLink = (url: string | null): url is string => /^https?:\/\//i.test(url ?? '')

/** `photos` is off for a class where nobody has one, so it isn't a wall of FIG logos. */
export function PlacementTile({ p, photos }: { p: PublicPlacement; photos: boolean }) {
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
    <li className={photos ? 'placement-card' : 'placement-card no-photo'}>
      {photos && (
        <div className="placement-photo">
          <Headshot src={p.headshot_url} name={p.name} sizes="(max-width: 600px) 112px, 280px" />
        </div>
      )}
      <div className="placement-who">
        <div>
          <h4 className="placement-name">{p.name}</h4>
          {p.title && <p className="placement-title">{p.title}</p>}
        </div>
        {isLink(p.linkedin_url) && (
          <a href={p.linkedin_url} target="_blank" rel="noopener noreferrer" className="placement-linkedin" aria-label={`${p.name} on LinkedIn`} title="LinkedIn">
            <svg viewBox="0 0 24 24" width={22} height={22} fill="currentColor" aria-hidden>
              <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 0 1-2.063-2.065 2.064 2.064 0 1 1 2.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
            </svg>
          </a>
        )}
      </div>
      {site
        ? <a href={site} target="_blank" rel="noopener noreferrer" className="placement-firm">{firm}</a>
        : <div className="placement-firm">{firm}</div>}
    </li>
  )
}
