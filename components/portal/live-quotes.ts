'use client'
// Live prices for the portal. Every component that shows prices registers its
// symbols here, and one loop per browser tab asks /api/quotes for all of them
// every 10 seconds while the market is open and the tab is in view. Components
// re-render with the new prices; nothing reloads, so anything sorted, expanded
// or half-typed on the page stays as it is.
import { useEffect, useMemo, useSyncExternalStore } from 'react'
import { marketHours } from '@/lib/format'
import { keepsStockHours } from '@/lib/markets'
import type { Quote } from '@/lib/types'

/** Time between price updates while the market is open. */
export const POLL_MS = 10_000
/** When nothing has traded for a while (a market holiday), check less often.
 *  Also how often futures, crypto and foreign markets are checked after hours. */
const QUIET_MS = 60_000
const QUIET_AFTER = 20 * 60_000
/** Symbols per request; /api/quotes accepts up to 80. */
const PER_REQUEST = 80

export type LiveStatus = {
  /** Goes up by one whenever a price changes; 0 until the first change. */
  version: number
  /** Newest trade time among the prices fetched here (ms since epoch), 0 before the first fetch. */
  newest: number
  /** A fetch is in flight. */
  pending: boolean
  /** The last fetch failed (offline, or the data source is down). */
  failed: boolean
}

const SERVER: LiveStatus = { version: 0, newest: 0, pending: false, failed: false }
const EMPTY: Record<string, Quote> = {}

let status = SERVER
const quotes = new Map<string, Quote>()
const watchers = new Map<number, string[]>()
const listeners = new Set<() => void>()
/** Symbols asked for at least once, so "no price" can be told apart from "still loading". */
const tried = new Set<string>()
let nextId = 0
let lastFetch = 0
let inflight: Promise<void> | null = null
let timer: number | null = null
let soon: number | null = null

function publish(patch: Partial<LiveStatus>) {
  status = { ...status, ...patch }
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

const normalize = (s: string) => s.trim().toUpperCase()

/** Keeps a quote unless the one already held is newer. True if anything changed. */
function keep(q: Quote | null | undefined) {
  if (!q?.symbol || typeof q.price !== 'number') return false
  const symbol = normalize(q.symbol)
  const had = quotes.get(symbol)
  if (had && (had.time ?? 0) > (q.time ?? 0)) return false
  if (had && had.price === q.price && had.previousClose === q.previousClose && had.time === q.time) return false
  quotes.set(symbol, q)
  return true
}

/** Newest trade time among US stocks and funds. */
function newestTime() {
  let t = 0
  for (const [symbol, q] of quotes) if (q.time && q.time > t && keepsStockHours(symbol)) t = q.time
  return t
}

function wanted() {
  const all = new Set<string>()
  for (const list of watchers.values()) for (const s of list) all.add(s)
  return [...all].sort()
}

/** Fetches every watched symbol now (market open or not). Callers share a fetch already in flight. */
export function refreshQuotes(): Promise<void> {
  if (inflight) return inflight
  const symbols = wanted()
  if (!symbols.length) return Promise.resolve()
  lastFetch = Date.now()
  publish({ pending: true })
  inflight = (async () => {
    const lists: string[][] = []
    for (let i = 0; i < symbols.length; i += PER_REQUEST) lists.push(symbols.slice(i, i + PER_REQUEST))
    const results = await Promise.allSettled(lists.map(async list => {
      const res = await fetch(`/api/quotes?symbols=${encodeURIComponent(list.join(','))}`, { cache: 'no-store' })
      if (!res.ok) throw new Error(`Quotes request failed (${res.status})`)
      return ((await res.json())?.quotes ?? {}) as Record<string, Quote>
    }))
    let ok = false
    let changed = false
    for (const r of results) {
      if (r.status !== 'fulfilled') continue
      ok = true
      for (const q of Object.values(r.value)) if (keep(q)) changed = true
    }
    for (const s of symbols) tried.add(s)
    inflight = null
    publish({ pending: false, failed: !ok, version: changed ? status.version + 1 : status.version, newest: newestTime() })
    // Something that mounted while this was in flight and has no price yet goes next.
    if (wanted().some(s => !tried.has(s))) fetchSoon()
  })()
  return inflight
}

function fetchSoon() {
  if (soon !== null) return
  // A short wait gathers every component that mounts in the same render.
  soon = window.setTimeout(() => { soon = null; void refreshQuotes() }, 50)
}

function tick() {
  if (!watchers.size || document.visibilityState !== 'visible') return
  const hours = marketHours()
  if (!hours.refresh && wanted().every(keepsStockHours)) return
  const newest = newestTime()
  const quiet = !hours.refresh || (hours.open && newest > 0 && Date.now() - newest > QUIET_AFTER)
  if (Date.now() - lastFetch >= (quiet ? QUIET_MS : POLL_MS) - 250) void refreshQuotes()
}

function start() {
  if (timer !== null) return
  timer = window.setInterval(tick, 2_000)
  document.addEventListener('visibilitychange', tick)
  window.addEventListener('online', tick)
}

function stop() {
  if (timer === null) return
  window.clearInterval(timer)
  timer = null
  document.removeEventListener('visibilitychange', tick)
  window.removeEventListener('online', tick)
}

function watch(symbols: string[], initial: Record<string, Quote>) {
  const id = ++nextId
  watchers.set(id, symbols)
  for (const q of Object.values(initial)) keep(q)
  // The server priced the page moments ago, so the first update can wait a round.
  if (!lastFetch) lastFetch = Date.now()
  start()
  // Another part of the page may already have a price that this one started without.
  if (symbols.some(s => quotes.has(s) && !initial[s])) publish({ version: status.version + 1, newest: newestTime() })
  if (symbols.some(s => !quotes.has(s) && !tried.has(s))) fetchSoon()
  return () => {
    watchers.delete(id)
    if (!watchers.size) stop()
  }
}

/** True once every symbol has been asked for at least once (whether or not a price came back). */
export function triedAll(symbols: string[]) {
  return symbols.every(s => tried.has(normalize(s)))
}

/** The fetch loop's state, for status lines. */
export function useLiveStatus(): LiveStatus {
  return useSyncExternalStore(subscribe, () => status, () => SERVER)
}

/** Just the version: re-renders only when a price changes. */
export function useLiveVersion(): number {
  return useSyncExternalStore(subscribe, () => status.version, () => 0)
}

/** Live quotes for these symbols, starting from the ones the server rendered
 *  with (`initial`), so the first render matches the server's HTML. */
export function useLiveQuotes(symbols: readonly (string | null | undefined)[], initial: Record<string, Quote> = EMPTY): Record<string, Quote> {
  const key = [...new Set(symbols.filter((s): s is string => Boolean(s && s.trim())).map(normalize))].sort().join(',')
  const version = useLiveVersion()
  useEffect(() => (key ? watch(key.split(','), initial) : undefined), [key, initial])
  return useMemo(() => {
    if (version === 0 || !key) return initial
    const out: Record<string, Quote> = { ...initial }
    for (const s of key.split(',')) {
      const q = quotes.get(s)
      const had = out[s]
      if (q && (!had || (q.time ?? 0) >= (had.time ?? 0))) out[s] = q
    }
    return out
  }, [version, key, initial])
}
