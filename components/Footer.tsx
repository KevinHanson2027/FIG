import Link from 'next/link'
import { SITE_NAV } from '@/lib/site-nav'

// The menu again, one column per dropdown. Pages that aren't in a dropdown come first.
const COLUMNS = [
  { label: 'Pages', pages: SITE_NAV.flatMap(e => ('pages' in e ? [] : [e])) },
  ...SITE_NAV.flatMap(e => ('pages' in e ? [e] : [])),
]

export default function Footer() {
  return (
    <footer className="footer">
      <div className="footer-content">
        <div className="footer-column">
          <div className="footer-logo">FIG</div>
        </div>
        {COLUMNS.map(c => (
          <div key={c.label} className="footer-column">
            <h4>{c.label}</h4>
            {c.pages.map(p => <Link key={p.href} href={p.href}>{p.label}</Link>)}
          </div>
        ))}
        <div className="footer-column">
          <h4>Connect</h4>
          <Link href="/login">Member Portal</Link>
          <div className="social">
            <a
              href="https://www.linkedin.com/company/fairfield-investment-group/posts/?feedView=all"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="FIG on LinkedIn"
            >
              in
            </a>
          </div>
        </div>
      </div>
    </footer>
  )
}
