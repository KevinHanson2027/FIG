'use client'
// Status line for live prices: "● Live · 2:31:07 PM ET" while the market is
// open, "Market closed · prices as of 4:00 PM ET" after. The prices themselves
// update through live-quotes (every 10 seconds); the button fetches them now.
import { useEffect, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { marketHours, priceTime } from '@/lib/format'
import { refreshQuotes, useLiveStatus } from './live-quotes'
import { useMaybePortfolio } from './LivePortfolio'

/** "Live" only while the newest price is at most this old. */
const FRESH_MS = 5 * 60_000

export function LivePrices({ quotedAt, asOf, compact = false }: {
  /** Newest quote time the server rendered with (ms since epoch). */
  quotedAt: number | null
  /** That time as text from the server, e.g. "2:31 PM ET" or "Fri 4:00 PM ET". */
  asOf: string | null
  /** Just a dot (with the status as a tooltip), for small tiles. */
  compact?: boolean
}) {
  const status = useLiveStatus()
  const portfolio = useMaybePortfolio()
  const [clock, setClock] = useState<{ now: number; open: boolean } | null>(null)
  const [manual, setManual] = useState(false)

  useEffect(() => {
    const update = () => setClock({ now: Date.now(), open: marketHours().open })
    update()
    const id = window.setInterval(update, 15_000)
    return () => window.clearInterval(id)
  }, [])

  // The newest holding's price time (inside <LivePortfolio>; indexes like the
  // Nasdaq keep ticking after the close, so they don't count). Until the
  // browser has fetched prices of its own (and on the server), the server's
  // text is shown, so both render the same.
  const newest = portfolio ? portfolio.quotedAt ?? 0 : Math.max(status.newest, quotedAt ?? 0)
  const now = clock ? Math.max(clock.now, newest) : 0
  const live = clock !== null && clock.open && newest > 0 && now - newest < FRESH_MS
  const at = status.version > 0 && newest > 0 ? priceTime(newest, live) : asOf
  const text = !at ? 'Prices unavailable right now'
    : live ? `Live · ${at}`
    : clock?.open === false ? `Market closed · prices as of ${at}`
    : `Prices as of ${at}`

  function refresh() {
    setManual(true)
    refreshQuotes().finally(() => setManual(false))
  }

  if (compact) {
    return live ? <span className="live-dot" role="img" aria-label={text} title={text} /> : null
  }
  return (
    <span className="live-prices">
      {live && <span className="live-dot" aria-hidden />}
      <span>{text}</span>
      <button type="button" className="live-refresh" onClick={refresh} disabled={manual} aria-label="Refresh prices" title="Refresh prices">
        <RefreshCw size={13} className={manual ? 'spin' : undefined} aria-hidden />
      </button>
    </span>
  )
}
