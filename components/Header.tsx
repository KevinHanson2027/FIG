'use client'
import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ChevronDown, Menu, UserRound, X } from 'lucide-react'
import { SITE_NAV, currentPage, type NavPage } from '@/lib/site-nav'

export default function Header() {
  const pathname = usePathname()
  const current = currentPage(pathname)
  const currentGroup = SITE_NAV.find(e => 'pages' in e && e.pages.some(p => p.href === current))?.label ?? null
  const [menuOpen, setMenuOpen] = useState(false)
  // The dropdown that's open, or the open list in the phone menu.
  const [openGroup, setOpenGroup] = useState<string | null>(null)
  const [signedIn, setSignedIn] = useState(false)
  const hovering = useRef(false)

  const close = () => { setMenuOpen(false); setOpenGroup(null) }
  const toggle = (label: string) => setOpenGroup(open => (open === label ? null : label))

  // Supabase keeps the session in an sb-…-auth-token cookie; enough to pick the button label.
  useEffect(() => { setSignedIn(/(^|; )sb-[^=]+-auth-token/.test(document.cookie)) }, [])
  useEffect(() => { setMenuOpen(false); setOpenGroup(null) }, [pathname])

  useEffect(() => {
    document.body.style.overflow = menuOpen ? 'hidden' : ''
    return () => { document.body.style.overflow = '' }
  }, [menuOpen])

  useEffect(() => {
    if (!menuOpen && !openGroup) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      // Don't leave the keyboard on a link that's about to be hidden.
      document.activeElement?.closest('.dropdown')?.querySelector('button')?.focus()
      close()
    }
    const onDown = (e: PointerEvent) => {
      if (!(e.target as Element).closest('.dropdown, .mobile-menu, .nav-toggle')) setOpenGroup(null)
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onDown)
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('pointerdown', onDown) }
  }, [menuOpen, openGroup])

  const link = (p: NavPage) => (
    <Link href={p.href} className={p.href === current ? 'active' : undefined} aria-current={p.href === current ? 'page' : undefined} onClick={close}>{p.label}</Link>
  )
  const portalButton = (
    <Link href={signedIn ? '/portal' : '/login'} className="header-login">
      <UserRound size={16} aria-hidden /> {signedIn ? 'My Portal' : 'Member Login'}
    </Link>
  )

  return (
    <header className="header">
      <div className="header-content">
        <Link href="/" className="logo" aria-label="Fairfield Investment Group home">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/Website Assets/Logos/FIG Primary Logo.svg" alt="Fairfield Investment Group" style={{ height: '50px', width: 'auto' }} />
        </Link>

        <nav className="header-nav" aria-label="Main">
          <ul className="nav">
            {SITE_NAV.map(e => 'pages' in e ? (
              // A mouse opens it by pointing. Touch and the keyboard use the button.
              <li key={e.label} className={`dropdown${openGroup === e.label ? ' open' : ''}`}
                onPointerEnter={ev => { if (ev.pointerType === 'mouse') { hovering.current = true; setOpenGroup(e.label) } }}
                onPointerLeave={ev => { if (ev.pointerType === 'mouse') { hovering.current = false; setOpenGroup(null) } }}
                onBlur={ev => { if (ev.relatedTarget && !ev.currentTarget.contains(ev.relatedTarget)) setOpenGroup(null) }}>
                <button type="button" className={`dropbtn${currentGroup === e.label ? ' active' : ''}`} aria-expanded={openGroup === e.label}
                  onClick={() => (hovering.current ? setOpenGroup(e.label) : toggle(e.label))}>
                  {e.label} <ChevronDown size={14} aria-hidden />
                </button>
                <ul className="dropdown-content">
                  {e.pages.map(p => <li key={p.href}>{link(p)}</li>)}
                </ul>
              </li>
            ) : <li key={e.href}>{link(e)}</li>)}
          </ul>
          {portalButton}
        </nav>

        <button type="button" className="nav-toggle" aria-label={menuOpen ? 'Close menu' : 'Open menu'} aria-expanded={menuOpen} aria-controls="mobile-menu"
          onClick={() => { setMenuOpen(!menuOpen); setOpenGroup(menuOpen ? null : currentGroup) }}>
          {menuOpen ? <X size={26} /> : <Menu size={26} />}
        </button>
      </div>

      <div id="mobile-menu" className="mobile-menu" hidden={!menuOpen}>
        <ul>
          {SITE_NAV.map(e => 'pages' in e ? (
            <li key={e.label}>
              <button type="button" className="mobile-group" aria-expanded={openGroup === e.label} onClick={() => toggle(e.label)}>
                {e.label} <ChevronDown size={18} aria-hidden style={{ transform: openGroup === e.label ? 'rotate(180deg)' : undefined, transition: 'transform .2s' }} />
              </button>
              {openGroup === e.label && (
                <ul className="mobile-sub">
                  {e.pages.map(p => <li key={p.href}>{link(p)}</li>)}
                </ul>
              )}
            </li>
          ) : <li key={e.href}>{link(e)}</li>)}
        </ul>
        <div className="mobile-menu-foot">{portalButton}</div>
      </div>
    </header>
  )
}
