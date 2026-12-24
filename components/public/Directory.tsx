'use client'
// The search bar and filters of the Members and Placements pages. The filter
// and the search are kept in the page's address (?team=technology&q=ann), so a
// link, the Back button and a browser without JavaScript all show the same people.
import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import { Search } from 'lucide-react'

/** The filter that shows everyone. */
export const ALL = 'all'
export type FilterGroup = { heading?: string; filters: { id: string; label: string }[] }

/** What the visitor picked and typed. `param` is the filter's name in the
 *  address and `start` is the filter the page opens on. Typing before picking
 *  one searches everyone. */
export function useDirectory({ param, groups, start }: { param: string; groups: FilterGroup[]; start: string }) {
  const pathname = usePathname()
  const params = useSearchParams()
  const inAddress = params.get('q') ?? ''
  const [text, setText] = useState(inAddress)
  const saved = useRef(inAddress)
  const timer = useRef<ReturnType<typeof setTimeout>>()

  // The address changed some other way, such as the menu's own link.
  useEffect(() => {
    if (inAddress === saved.current) return
    saved.current = inAddress
    setText(inAddress)
  }, [inAddress])
  useEffect(() => () => clearTimeout(timer.current), [])

  const asked = params.get(param)
  const picked = groups.some(g => g.filters.some(f => f.id === asked)) ? asked : null
  const active = picked ?? (text.trim() ? ALL : start)

  function address(filter: string | null, typed: string) {
    const next = new URLSearchParams(params)
    if (filter && !(filter === ALL && start === ALL)) next.set(param, filter)
    else next.delete(param)
    if (typed.trim()) next.set('q', typed.trim())
    else next.delete('q')
    const query = next.toString()
    return query ? `${pathname}?${query}` : pathname
  }

  function save(filter: string | null, typed: string) {
    clearTimeout(timer.current)
    saved.current = typed.trim()
    window.history.replaceState(null, '', address(filter, typed))
  }

  return {
    param, groups, text, picked, active,
    label: groups.flatMap(g => g.filters).find(f => f.id === active)?.label ?? '',
    here: address(picked, text),
    hrefFor: (filter: string) => address(filter, text),
    pick: (filter: string) => save(filter, text),
    type: (typed: string) => {
      setText(typed)
      clearTimeout(timer.current)
      timer.current = setTimeout(() => save(picked, typed), 300)
    },
    /** Puts what was just typed in the address right away. */
    finish: () => { if (text.trim() !== saved.current) save(picked, text) },
    clear: () => { setText(''); save(picked, '') },
  }
}

export function Directory({ dir, search, filterBy, found, children }: {
  dir: ReturnType<typeof useDirectory>
  /** The hint in the search bar. */
  search: string
  /** What the filters choose by, for screen readers. */
  filterBy: string
  found: boolean
  children: React.ReactNode
}) {
  const box = useRef<HTMLElement>(null)
  const row = useRef<HTMLElement>(null)
  const all = dir.groups.flatMap(g => g.filters).find(f => f.id === ALL)

  // On phones the filters are one row that slides sideways: keep the picked one in view.
  useEffect(() => {
    const on = row.current?.querySelector<HTMLElement>('[aria-current]')
    if (row.current && on) row.current.scrollLeft = on.offsetLeft - (row.current.clientWidth - on.offsetWidth) / 2
  }, [dir.active])

  function pick(e: React.MouseEvent, filter: string) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return // opening it in a new tab
    e.preventDefault()
    dir.pick(filter)
    // Start the new list from its top.
    if (box.current && box.current.getBoundingClientRect().top < 0) box.current.scrollIntoView()
  }

  return (
    <section ref={box} className="directory" aria-label={search}>
      <form className="directory-search" role="search" onSubmit={e => { e.preventDefault(); dir.finish(); (document.activeElement as HTMLElement | null)?.blur() }}>
        <Search size={20} aria-hidden />
        <input type="search" name="q" value={dir.text} placeholder={search} aria-label={search} autoComplete="off" enterKeyHint="search"
          onChange={e => dir.type(e.target.value)} onBlur={dir.finish} />
        {dir.picked && <input type="hidden" name={dir.param} value={dir.picked} />}
      </form>

      <nav ref={row} className="directory-filters" aria-label={filterBy}>
        {dir.groups.map((g, i) => (
          <div key={i}>
            {g.heading && <h2>{g.heading}</h2>}
            <ul>
              {g.filters.map(f => (
                <li key={f.id}>
                  <Link href={dir.hrefFor(f.id)} replace scroll={false} prefetch={false} aria-current={f.id === dir.active ? 'true' : undefined} onClick={e => pick(e, f.id)}>{f.label}</Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      <div className="directory-results">
        <p className="ui-sr-only" role="status">{found ? `Showing ${dir.text.trim() ? `results for ${dir.text.trim()} in ` : ''}${dir.label}` : 'No one found'}</p>
        {found ? children : (
          <div className="directory-empty">
            <p>No one matches “{dir.text.trim()}”{dir.active === ALL ? '' : ` in ${dir.label}`}.</p>
            {dir.active !== ALL && all && <Link href={dir.hrefFor(ALL)} replace scroll={false} prefetch={false} onClick={e => pick(e, ALL)}>Search {all.label.toLowerCase()}</Link>}
            <button type="button" onClick={dir.clear}>Clear search</button>
          </div>
        )}
      </div>
    </section>
  )
}
