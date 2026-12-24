'use client'
// The portfolio, priced again in the browser each time live quotes arrive.
// Server pages wrap portfolio views in <LivePortfolio seed={…}> (the seed comes
// from loadPortfolio), and client components inside read the current numbers
// with usePortfolio(). The first render uses the server's quotes, so it
// matches the HTML the server sent.
import { createContext, useContext, useEffect, useMemo, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { marketHours, todayET } from '@/lib/format'
import { buildPortfolio, type Portfolio, type PortfolioSeed, type SpyReturns } from '@/lib/portfolio'
import { useLiveQuotes, useLiveVersion } from './live-quotes'

const PortfolioContext = createContext<Portfolio | null>(null)

export function LivePortfolio({ seed, children }: { seed: PortfolioSeed; children: React.ReactNode }) {
  const symbols = useMemo(() => seed.holdings.map(h => h.ticker), [seed.holdings])
  const quotes = useLiveQuotes(symbols, seed.quotes)
  const portfolio = useMemo(() => buildPortfolio(seed.holdings, quotes, seed.cash, seed.options), [seed, quotes])
  useNextSession(seed.options.today)
  return <PortfolioContext.Provider value={portfolio}>{children}</PortfolioContext.Provider>
}

/** The live portfolio. Only inside <LivePortfolio>. */
export function usePortfolio(): Portfolio {
  const portfolio = useContext(PortfolioContext)
  if (!portfolio) throw new Error('usePortfolio() needs a <LivePortfolio> around it')
  return portfolio
}

/** The live portfolio if there is a <LivePortfolio> around, else null. */
export function useMaybePortfolio(): Portfolio | null {
  return useContext(PortfolioContext)
}

const SPY = ['SPY']

/** What the same money would have returned in the S&P 500 by now, by holding id. */
export function useSpyReturns(spy: SpyReturns | null | undefined): Record<string, number> {
  const now = useLiveQuotes(spy ? SPY : [], spy?.quotes).SPY?.price
  return useMemo(() => {
    if (!spy) return {}
    const since = now ? now / spy.price : 1
    return Object.fromEntries(Object.entries(spy.returns).map(([id, r]) => [id, (1 + r) * since - 1]))
  }, [spy, now])
}

/** A page left open overnight reloads its data once, when the next session's
 *  prices start coming in, so today's change (and anything bought yesterday)
 *  is measured from the right close. */
function useNextSession(today: string | undefined) {
  const router = useRouter()
  const version = useLiveVersion()
  const asked = useRef<string | null>(null)
  useEffect(() => {
    if (!today || version === 0 || asked.current === today) return
    if (todayET() !== today && marketHours().refresh) {
      asked.current = today
      router.refresh()
    }
  }, [version, today, router])
}

/** Briefly tints its contents green or red when `value` moves, like a ticker
 *  tape. `step` is the smallest change shown (1 for whole dollars). */
export function Tick({ value, step = 0.01, children }: { value: number | null | undefined; step?: number; children: React.ReactNode }) {
  const ref = useRef<HTMLSpanElement>(null)
  const last = useRef<number | null>(null)
  useEffect(() => {
    const now = value === null || value === undefined || !Number.isFinite(value) ? null : Math.round(value / step)
    const before = last.current
    last.current = now
    const el = ref.current
    if (!el || before === null || now === null || before === now) return
    el.classList.remove('tick-up', 'tick-down')
    void el.offsetWidth // restart the animation if it's still running
    el.classList.add(now > before ? 'tick-up' : 'tick-down')
  }, [value, step])
  return <span ref={ref} className="tick">{children}</span>
}
