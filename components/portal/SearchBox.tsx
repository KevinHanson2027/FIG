'use client'
// Search boxes: a plain one that filters the list beside it, and one that finds
// any stock, fund or index by name or ticker.
import { useEffect, useId, useRef, useState } from 'react'
import { Search } from 'lucide-react'
import type { SymbolMatch } from '@/lib/market'

/** "Mid-Cap" and "mid cap" both match, and a search finds the start of any word. */
const words = (s: string) => ` ${s.toLowerCase().replace(/[^a-z0-9&]+/g, ' ')}`
export const finds = (query: string, text: string) => words(text).includes(words(query).trimEnd())

export function SearchBox({ value, onChange, label, placeholder }: {
  value: string
  onChange: (value: string) => void
  /** Read out by screen readers. */
  label: string
  placeholder: string
}) {
  return (
    <label className="ui-search">
      <Search size={15} aria-hidden />
      <input className="ui-input" type="search" placeholder={placeholder} aria-label={label} value={value} onChange={e => onChange(e.target.value)} />
    </label>
  )
}

export function SymbolSearch({ onPick, placeholder = 'Search any stock' }: { onPick: (match: SymbolMatch) => void; placeholder?: string }) {
  const [query, setQuery] = useState('')
  const [found, setFound] = useState<{ query: string; matches: SymbolMatch[] } | null>(null)
  const [active, setActive] = useState(0)
  const [open, setOpen] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const id = useId()
  const wanted = query.trim()

  useEffect(() => {
    if (!wanted) return
    let current = true
    // A short wait, so typing "apple" is one search instead of five.
    const timer = window.setTimeout(async () => {
      const matches = await fetch(`/api/symbols?q=${encodeURIComponent(wanted)}`).then(r => r.json()).then(b => b.matches ?? []).catch(() => [])
      if (current) { setFound({ query: wanted, matches }); setActive(0) }
    }, 200)
    return () => { current = false; window.clearTimeout(timer) }
  }, [wanted])

  const matches = wanted && found ? found.matches : []
  const nothing = Boolean(wanted) && found?.query === wanted && matches.length === 0
  const showing = open && Boolean(wanted) && (matches.length > 0 || nothing)

  function pick(m: SymbolMatch) {
    onPick(m)
    setQuery('')
    setFound(null)
    setOpen(false)
    input.current?.blur()
  }

  function onKey(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      setOpen(true)
      setActive(a => (matches.length ? (a + (e.key === 'ArrowDown' ? 1 : -1) + matches.length) % matches.length : 0))
    } else if (e.key === 'Enter' && showing && matches[active]) {
      e.preventDefault()
      pick(matches[active])
    } else if (e.key === 'Escape') {
      setOpen(false)
    }
  }

  return (
    <div className="ui-search symbol-search">
      <Search size={15} aria-hidden />
      <input
        ref={input} className="ui-input" type="text" placeholder={placeholder} aria-label={placeholder} autoComplete="off" spellCheck={false}
        role="combobox" aria-autocomplete="list" aria-expanded={showing} aria-controls={id} aria-activedescendant={showing && matches[active] ? `${id}-${active}` : undefined}
        value={query} onChange={e => { setQuery(e.target.value); setOpen(true) }} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)} onKeyDown={onKey}
      />
      {showing && (
        <ul id={id} role="listbox" aria-label="Matches" className="symbol-matches">
          {matches.map((m, i) => (
            // Picked on mouse down, before the box loses focus and closes.
            <li key={m.symbol} id={`${id}-${i}`} role="option" aria-selected={i === active} className={i === active ? 'on' : ''}
              onMouseEnter={() => setActive(i)} onMouseDown={e => { e.preventDefault(); pick(m) }}>
              <strong>{m.symbol}</strong><span>{m.name}</span><small>{m.type}</small>
            </li>
          ))}
          {nothing && <li className="none">Nothing found for “{wanted}”.</li>}
        </ul>
      )}
    </div>
  )
}
