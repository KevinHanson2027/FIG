// Placements: where FIG members and alumni went, grouped by graduating class.
// Client-safe (no server imports): used by the public page, the Website
// editor's "Paste a list" and the member's own entry on My Profile.
import type { Placement } from '@/lib/types'

export type PlacementLine = { name: string; role: string; company: string; class_year: number | null }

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

/** One line in any of the formats people paste:
 *    Name - Role, Company            (what the About page used)
 *    Name | Role | Company | 2027
 *    Name <tab> Role <tab> Company <tab> 2027   (copied from a spreadsheet) */
export function parsePlacementLine(raw: string): PlacementLine | null {
  const line = raw.trim()
  if (!line) return null
  const year = (s: string | undefined) => (s && YEAR.test(s.trim()) ? Number(s.trim()) : null)

  const cells = line.includes('\t') ? line.split('\t') : line.includes('|') ? line.split('|') : null
  if (cells) {
    const [name, role, company, y] = cells.map(c => c.trim())
    return name && role && company ? { name, role, company, class_year: year(y) } : null
  }

  const dash = line.search(/\s[-–—]\s/)
  if (dash < 0) return null
  const name = line.slice(0, dash).trim()
  const rest = line.slice(dash).replace(/^\s[-–—]\s/, '').trim()
  // The company is after the last comma ("Marketing/Sales Analyst, REX Financial").
  const comma = rest.lastIndexOf(',')
  if (!name || comma < 1) return null
  const role = rest.slice(0, comma).trim()
  const company = rest.slice(comma + 1).trim()
  return role && company ? { name, role, company, class_year: null } : null
}

/** A pasted list. "Class of 2027" lines set the class for the lines below
 *  them; otherwise `defaultYear` is used. Lines that can't be read come back
 *  in `skipped`. */
export function parsePlacementList(text: string, defaultYear: number | null) {
  const rows: (PlacementLine & { class_year: number })[] = []
  const skipped: string[] = []
  let current = defaultYear
  for (const raw of text.split(/\r?\n/)) {
    if (!raw.trim()) continue
    const header = raw.match(CLASS_HEADER)
    if (header) { current = Number(header[1]); continue }
    const p = parsePlacementLine(raw)
    const y = p?.class_year ?? current
    if (p && y) rows.push({ ...p, class_year: y })
    else skipped.push(raw.trim())
  }
  return { rows, skipped }
}

export type PlacementClass = { year: number; items: Pick<Placement, 'id' | 'name' | 'role' | 'company'>[] }

/** Newest class first; within a class, the editors' order and then by name. */
export function groupByClass(list: Pick<Placement, 'id' | 'name' | 'role' | 'company' | 'class_year' | 'sort_order'>[]): PlacementClass[] {
  const byYear = new Map<number, typeof list>()
  for (const p of list) byYear.set(p.class_year, [...(byYear.get(p.class_year) ?? []), p])
  return [...byYear.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([year, items]) => ({
      year,
      items: [...items].sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name)),
    }))
}

/** The fallback list as placements (before schema v7 runs). */
export function legacyPlacements(text = CLASS_OF_2026, year = 2026) {
  return parsePlacementList(text, year).rows.map((r, i) => ({ ...r, id: `legacy-${i}`, sort_order: i + 1 }))
}
