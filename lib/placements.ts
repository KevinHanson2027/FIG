// Placements: where FIG members and alumni went, grouped by graduating class.
// Client-safe (no server imports): used by the public page, the Website
// editor's "Paste a list" and the member's own entry on My Profile.
import { sameCompany } from '@/lib/companies'
import type { PublicPlacement } from '@/lib/types'

export type PlacementLine = { name: string; role: string; company: string; class_year: number | null }

/** Which comes first after the name: "Mastercard, Product Management" or
 *  "Product Management, Mastercard". */
export type ListOrder = 'company-first' | 'role-first'

/** The Class of 2026 list that was on the About page. Shown until the
 *  placements table exists (schema v7) and seeded into it by schema.sql. */
export const CLASS_OF_2026 = `Sara Wentland - Debt Capital Markets Analyst, Bank of America
Matthew Byrnes - Wealth Management Intern, UBS
Andrew Burke - Marketing/Sales Analyst, REX Financial
Natalia Adamski - Real Estate & Private Markets Summer Analyst, UBS
Kelsey Volker - Investment and Sales Analyst, PGIM Investments
Lila Sullivan - Relationship Manager, MONECO Advisors
Matthew Celentano - Audit Intern, Forvis Mazars
Thomas Healey - Expert Services Analyst, Kroll
Paul Knieriem - Financial Advisor, Equitable Advisors
Brian Burke - Teaching Assistant Intern, Knopman Marks
Margaux Doran - Wealth Management Intern, UBS
Caleb Birchem - Sales Development Representative, GreenIRR`

const CLASS_HEADER = /^\s*class\s+of\s+(\d{4})\s*:?\s*$/i
const YEAR = /^(19|20)\d{2}$/

/** One line in any of the formats people paste, with or without a number in
 *  front. `order` says whether the company or the role comes first:
 *    1. Name - Company, Role
 *    Name | Company | Role | 2027
 *    Name <tab> Company <tab> Role <tab> 2027   (copied from a spreadsheet) */
export function parsePlacementLine(raw: string, order: ListOrder = 'company-first'): PlacementLine | null {
  const line = raw.trim().replace(/^\d{1,3}[.)]\s+/, '')
  if (!line) return null
  const inOrder = (first: string, second: string) => (order === 'company-first' ? { company: first, role: second } : { role: first, company: second })
  const year = (s: string | undefined) => (s && YEAR.test(s.trim()) ? Number(s.trim()) : null)

  const cells = line.includes('\t') ? line.split('\t') : line.includes('|') ? line.split('|') : null
  if (cells) {
    const [name, first, second, y] = cells.map(c => c.trim())
    return name && first && second ? { name, ...inOrder(first, second), class_year: year(y) } : null
  }

  const dash = line.search(/\s[-–—]\s/)
  if (dash < 0) return null
  const name = line.slice(0, dash).trim()
  const rest = line.slice(dash).replace(/^\s[-–—]\s/, '').trim()
  // Extra commas belong to the role. A second dash works like the comma.
  const cut = rest.includes(',')
    ? { at: order === 'company-first' ? rest.indexOf(',') : rest.lastIndexOf(','), length: 1 }
    : { at: rest.search(/\s[-–—]\s/), length: 3 }
  const first = rest.slice(0, Math.max(cut.at, 0)).trim()
  const second = rest.slice(cut.at + cut.length).trim()
  return name && first && second && cut.at > 0 ? { name, ...inOrder(first, second), class_year: null } : null
}

/** A pasted list. "Class of 2027" lines set the class for the lines below
 *  them; otherwise `defaultYear` is used. Lines that can't be read come back
 *  in `skipped`. */
export function parsePlacementList(text: string, defaultYear: number | null, order: ListOrder = 'company-first') {
  const rows: (PlacementLine & { class_year: number })[] = []
  const skipped: string[] = []
  let current = defaultYear
  for (const raw of text.split(/\r?\n/)) {
    if (!raw.trim()) continue
    const header = raw.match(CLASS_HEADER)
    if (header) { current = Number(header[1]); continue }
    const p = parsePlacementLine(raw, order)
    const y = p?.class_year ?? current
    if (p && y) rows.push({ ...p, class_year: y })
    else skipped.push(raw.trim())
  }
  return { rows, skipped }
}

/** The words of a name, without accents, apostrophes or "Jr." and "IV". */
const nameWords = (name: string) =>
  name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'’.]/g, '').split(/[^a-z0-9]+/).filter(w => w && !/^(jr|sr|ii|iii|iv)$/.test(w))

/** Whether two entries are the same person, so a list can be pasted again as
 *  it grows. The roster may spell a name differently ("Tommy" or "Thomas
 *  Fitzmaurice"), so in one class at one company the same last name is enough,
 *  or the same role and any name in common. */
export function samePerson(a: Omit<PlacementLine, 'class_year'> & { class_year: number }, b: typeof a) {
  if (a.class_year !== b.class_year) return false
  const [x, y] = [nameWords(a.name), nameWords(b.name)]
  if (x.join(' ') === y.join(' ')) return true
  if (!sameCompany(a.company, b.company)) return false
  return x.at(-1) === y.at(-1) || (a.role.trim().toLowerCase() === b.role.trim().toLowerCase() && x.some(w => y.includes(w)))
}

/** Newest class first; within a class, the editors' order and then by name. */
export function groupByClass<T extends { name: string; class_year: number; sort_order: number }>(list: T[]): { year: number; items: T[] }[] {
  const byYear = new Map<number, T[]>()
  for (const p of list) byYear.set(p.class_year, [...(byYear.get(p.class_year) ?? []), p])
  return [...byYear.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([year, items]) => ({
      year,
      items: [...items].sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name)),
    }))
}

/** A placement without the details that came with schema v9. */
export const plainPlacement = (p: Pick<PublicPlacement, 'id' | 'name' | 'class_year' | 'role' | 'company' | 'sort_order'>): PublicPlacement =>
  ({ ...p, company_url: null, title: null, linkedin_url: null, headshot_url: null })

/** The fallback list as placements (before schema v7 runs). */
export function legacyPlacements(text = CLASS_OF_2026, year = 2026): PublicPlacement[] {
  return parsePlacementList(text, year, 'role-first').rows.map((r, i) => plainPlacement({ ...r, id: `legacy-${i}`, sort_order: i + 1 }))
}
