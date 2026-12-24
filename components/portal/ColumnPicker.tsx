'use client'
// "Columns" above a table: tick what to show. Remembered on this device.
import { useEffect, useRef, useState } from 'react'
import { Columns3 } from 'lucide-react'

/** Which columns are on. `name` is where the choice is kept in this browser. */
export function useColumns<K extends string>(name: string, all: readonly { id: K; off?: boolean }[]) {
  const [shown, setShown] = useState<K[]>(() => all.filter(c => !c.off).map(c => c.id))
  const key = `fig-columns-${name}`

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(key) ?? 'null')
      if (Array.isArray(saved)) setShown(all.map(c => c.id).filter(id => saved.includes(id)))
    } catch { /* private window, or something else wrote there: keep the usual columns */ }
  }, [key, all])

  function toggle(id: K) {
    const next = all.map(c => c.id).filter(c => (c === id ? !shown.includes(c) : shown.includes(c)))
    setShown(next)
    try { localStorage.setItem(key, JSON.stringify(next)) } catch { /* not remembered, still shown */ }
  }
  return { shown, toggle }
}

export function ColumnPicker<K extends string>({ all, shown, toggle }: {
  all: readonly { id: K; label: string }[]
  shown: K[]
  toggle: (id: K) => void
}) {
  const box = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    const close = (e: Event) => {
      if (!box.current?.open || (e instanceof KeyboardEvent ? e.key !== 'Escape' : box.current.contains(e.target as Node))) return
      box.current.open = false
    }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', close)
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', close) }
  }, [])

  return (
    <details className="ui-pop" ref={box}>
      <summary className="ui-btn ui-btn-ghost ui-btn-sm"><Columns3 size={15} aria-hidden /> Columns</summary>
      <div className="ui-pop-body" role="group" aria-label="Columns to show">
        {all.map(c => (
          <label key={c.id} className="ui-check">
            <input type="checkbox" checked={shown.includes(c.id)} onChange={() => toggle(c.id)} /> {c.label}
          </label>
        ))}
      </div>
    </details>
  )
}
