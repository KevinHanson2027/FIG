'use client'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'

/** A <select> that updates one URL search param (server re-renders the data).
 *  With `remember`, the choice is also kept in a cookie of that name, for the
 *  next visit without the param. */
export function SelectNav({ param, value, options, label, remember }: { param: string; value: string; options: { value: string; label: string }[]; label: string; remember?: string }) {
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()
  return (
    <select
      className="ui-select ui-select-sm"
      aria-label={label}
      value={value}
      style={{ maxWidth: 220 }}
      onChange={e => {
        if (remember) document.cookie = `${remember}=${encodeURIComponent(e.target.value)}; path=/; max-age=31536000; samesite=lax`
        const q = new URLSearchParams(params.toString())
        q.set(param, e.target.value)
        router.push(`${pathname}?${q}`, { scroll: false })
      }}
    >
      {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  )
}
