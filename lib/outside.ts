import 'server-only'
import { unstable_cache } from 'next/cache'

// Everything the site reads from other websites goes through here: Yahoo
// Finance, the news feeds, the Fed and the statistics offices. A request gives
// up after a few seconds, and a source that keeps us waiting is left alone for
// half a minute, so one stuck website can't hold up a page.

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36'

/** Per source: when it may be asked again, and how many requests in a row got no answer. */
const sources = new Map<string, { restUntil: number; missed: number }>()

export const isResting = (source: string) => Date.now() < (sources.get(source)?.restUntil ?? 0)

export type AskOptions = Omit<RequestInit, 'headers' | 'cache' | 'signal'> & {
  headers?: Record<string, string>
  /** Give up after this many milliseconds. */
  wait?: number
  /** What to leave alone if it doesn't answer. By default, that website. */
  source?: string
}

/** fetch() for other websites, always fresh. Throws when there's no answer in
 *  time, or while the source is being left alone. */
export async function ask(url: string, { wait = 8_000, source = new URL(url).host, headers, ...init }: AskOptions = {}): Promise<Response> {
  const state = sources.get(source) ?? { restUntil: 0, missed: 0 }
  sources.set(source, state)
  const start = Date.now()
  if (start < state.restUntil) throw new Error(`${source} is being left alone for a moment`)
  try {
    const res = await fetch(url, { ...init, headers: { 'User-Agent': UA, ...headers }, cache: 'no-store', signal: AbortSignal.timeout(wait) })
    state.missed = 0
    if (res.status === 429) state.restUntil = Date.now() + 60_000 // "too many requests"
    return res
  } catch (e) {
    // A much longer gap means this server was asleep in between, which says nothing about the source.
    const missed = (e as Error).name === 'TimeoutError' && Date.now() - start < wait + 3_000
    if (missed && ++state.missed >= 2) state.restUntil = Date.now() + 30_000
    throw e
  }
}

/** A page or file from another website, kept for 12 hours. Null if it can't be read right now. */
export async function savedPage(url: string): Promise<string | null> {
  try {
    return await unstable_cache(async () => {
      const res = await ask(url, { headers: { Accept: 'text/html,text/calendar,application/json,*/*', 'Accept-Language': 'en-US,en;q=0.9' } })
      if (!res.ok) throw new Error(`${url} answered ${res.status}`)
      return res.text()
    }, ['saved-page', url], { revalidate: 43_200 })()
  } catch {
    return null
  }
}
