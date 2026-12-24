// The public website's menu, in order. The top menu, the phone menu and the
// footer are all built from this list, so pages are added and moved here.
export type NavPage = { label: string; href: string }
export type NavGroup = { label: string; pages: NavPage[] }

export const SITE_NAV: (NavPage | NavGroup)[] = [
  { label: 'Home', href: '/' },
  { label: 'Placements', href: '/placements' },
  { label: 'Holdings', href: '/holdings' },
  {
    label: 'About',
    pages: [
      { label: 'About Us', href: '/about' },
      { label: 'Members', href: '/members' },
      { label: 'History, Mission, & Values', href: '/about/history' },
    ],
  },
  {
    label: 'Recruiting',
    pages: [
      { label: 'Get Involved', href: '/get-involved' },
      { label: 'Resources', href: '/resources' },
    ],
  },
]

/** The menu page an address belongs to: someone's bio is under Members. */
export function currentPage(pathname: string): string | undefined {
  return SITE_NAV.flatMap(e => ('pages' in e ? e.pages : [e]))
    .filter(p => pathname === p.href || pathname.startsWith(`${p.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href
}
