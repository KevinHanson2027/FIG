'use client'
import { useEffect, useRef } from 'react'

/** A row of tabs. On a phone it scrolls sideways, and opens with the current tab in view. */
export function TabStrip({ label, active, children }: { label: string; active: string; children: React.ReactNode }) {
  const strip = useRef<HTMLElement>(null)
  useEffect(() => {
    const nav = strip.current, tab = nav?.querySelector('[aria-current]')
    if (!nav || !tab) return
    const a = nav.getBoundingClientRect(), b = tab.getBoundingClientRect()
    if (b.left < a.left || b.right > a.right) nav.scrollLeft += b.left - a.left - (a.width - b.width) / 2
  }, [active])
  return <nav ref={strip} className="ui-tabs" aria-label={label}>{children}</nav>
}
