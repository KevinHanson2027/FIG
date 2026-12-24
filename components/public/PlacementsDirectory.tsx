'use client'
// The Placements page's cards, by class, with a search bar and class filters.
// It opens on the newest class.
import { companyNames } from '@/lib/companies'
import { groupByClass } from '@/lib/placements'
import { search } from '@/lib/search'
import type { PublicPlacement } from '@/lib/types'
import { ALL, Directory, useDirectory } from './Directory'
import { PlacementTile } from './PlacementTile'

export function PlacementsDirectory({ placements }: { placements: PublicPlacement[] }) {
  const years = groupByClass(placements).map(c => c.year)
  const dir = useDirectory({
    param: 'class',
    groups: [{ heading: 'Class year', filters: [...years.map(y => ({ id: String(y), label: String(y) })), { id: ALL, label: 'All classes' }] }],
    start: String(years[0]),
  })

  const inView = dir.active === ALL ? placements : placements.filter(p => String(p.class_year) === dir.active)
  const found = groupByClass(search(inView, dir.text, p => `${p.name} ${p.title ?? ''} ${companyNames(p.company)} ${p.role} class of ${p.class_year}`))
  const withPhotos = new Set(placements.filter(p => p.headshot_url).map(p => p.class_year))

  return (
    <Directory dir={dir} search="Search name, company or role" filterBy="Class year" found={found.length > 0}>
      {found.map(c => (
        <section key={c.year} className="directory-section">
          <h2>Class of {c.year}</h2>
          <ul className="person-grid">
            {c.items.map(p => <PlacementTile key={p.id} p={p} photos={withPhotos.has(c.year)} />)}
          </ul>
        </section>
      ))}
    </Directory>
  )
}
