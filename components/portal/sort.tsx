'use client'
// Sorting for the portal's tables: click a column to sort by it, click again to
// turn it around. The heading is a real button, so it works from the keyboard.
import { useState } from 'react'
import { ArrowDown, ArrowUp } from 'lucide-react'

/** Null: the list's own order. */
export type Sort<K extends string> = { key: K; asc: boolean } | null

export function useSort<K extends string>(first: Sort<K> = null) {
  const [sort, setSort] = useState<Sort<K>>(first)
  /** Words sort A to Z first, numbers largest first. A list that starts in its
   *  own order goes back to it on the third click. */
  function toggle(key: K, numeric: boolean) {
    setSort(s => (s?.key !== key ? { key, asc: !numeric } : s.asc === !numeric ? { key, asc: numeric } : first ? { key, asc: !numeric } : null))
  }
  return { sort, toggle }
}

/** Rows in order. Blanks go last either way. */
export function sorted<T, K extends string>(rows: T[], sort: Sort<K>, value: (row: T, key: K) => string | number | null | undefined): T[] {
  if (!sort) return rows
  const turn = sort.asc ? 1 : -1
  return [...rows].sort((a, b) => {
    const x = value(a, sort.key) ?? null, y = value(b, sort.key) ?? null
    if (x === null || y === null) return Number(x === null) - Number(y === null)
    return turn * (typeof x === 'string' ? x.localeCompare(String(y)) : x - Number(y))
  })
}

export function SortHead<K extends string>({ id, label, title, numeric = false, sort, onSort, className = '' }: {
  id: K
  label: React.ReactNode
  /** What the column means, on hover. */
  title?: string
  numeric?: boolean
  sort: Sort<K>
  onSort: (key: K, numeric: boolean) => void
  className?: string
}) {
  const on = sort?.key === id
  return (
    <th className={`${numeric ? 'num ' : ''}${className}`} title={title} aria-sort={on ? (sort.asc ? 'ascending' : 'descending') : 'none'}>
      <button type="button" className={`ui-sort${on ? ' on' : ''}`} onClick={() => onSort(id, numeric)}>
        {label}
        {on && (sort.asc ? <ArrowUp size={12} aria-hidden /> : <ArrowDown size={12} aria-hidden />)}
      </button>
    </th>
  )
}
