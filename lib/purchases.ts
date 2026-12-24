// Every purchase behind a holding: when FIG bought, how many shares, and what
// they cost. Fidelity's positions file only has the total and the average, so
// these are worked out from its activity history (see planDates in
// lib/fidelity.ts) and kept with the portfolio settings, by holding.
//
// Fidelity's share count and cost basis stay the truth: a holding's purchases
// are used only while they add up to both. After a trade they stop matching
// until the next history file, and the portal goes back to the first date.
import type { Holding } from '@/lib/types'

/** What's left of one day's purchase of a stock. */
export type Purchase = { date: string; shares: number; cost: number }

/** Purchases by holding id. `through` is the last day of trading they include. */
export type PurchaseBook = Record<string, { through: string; buys: Purchase[] }>

/** One line of the activity history. Sales have negative shares. */
export type Trade = { date: string; shares: number; cost: number | null; split?: boolean }

type Held = Pick<Holding, 'ticker' | 'shares' | 'cost_basis'>

const round = (n: number, digits: number) => Math.round(n * 10 ** digits) / 10 ** digits
const total = (buys: Purchase[], key: 'shares' | 'cost') => buys.reduce((sum, b) => sum + b[key], 0)

/** Do these purchases add up to what Fidelity says FIG holds? */
export function addsUp(buys: Purchase[], holding: Held) {
  const shares = Number(holding.shares ?? 0)
  if (buys.length === 0 || shares <= 0) return false
  if (Math.abs(total(buys, 'shares') - shares) > Math.max(0.001, shares * 0.005)) return false
  if (holding.cost_basis === null || holding.cost_basis === undefined) return true
  const cost = shares * Number(holding.cost_basis)
  return Math.abs(total(buys, 'cost') - cost) <= Math.max(1, cost * 0.01)
}

/** The purchases FIG still holds after these trades (oldest first). Sales use up
 *  the oldest shares first, as Fidelity does, and splits scale what's held.
 *  Null when shares came in without a price, such as a transfer. */
export function openPurchases(trades: Trade[], start: Purchase[] = []): Purchase[] | null {
  let open = start.map(b => ({ ...b }))
  for (const t of trades) {
    if (t.split) {
      const held = total(open, 'shares')
      if (held > 0) for (const b of open) b.shares *= (held + t.shares) / held
    } else if (t.shares > 0) {
      open.push({ date: t.date, shares: t.shares, cost: t.cost ?? NaN })
    } else {
      let left = -t.shares
      for (const b of open) {
        const sold = Math.min(left, b.shares)
        if (sold <= 0) break
        b.cost *= 1 - sold / b.shares
        b.shares -= sold
        left -= sold
      }
      open = open.filter(b => b.shares > 1e-6)
    }
  }
  if (open.some(b => Number.isNaN(b.cost))) return null

  // One order often fills in parts: list each day once.
  const byDay = new Map<string, Purchase>()
  for (const b of open) {
    const day = byDay.get(b.date) ?? { date: b.date, shares: 0, cost: 0 }
    byDay.set(b.date, { date: b.date, shares: day.shares + b.shares, cost: day.cost + b.cost })
  }
  return [...byDay.values()]
    .map(b => ({ date: b.date, shares: round(b.shares, 6), cost: round(b.cost, 2) }))
    .sort((a, b) => a.date.localeCompare(b.date))
}

/** A holding's saved purchases, or null if they aren't known or no longer add up. */
export function purchasesOf(holding: Held & { id: string }, book: PurchaseBook | null | undefined): Purchase[] | null {
  const saved = holding.ticker ? book?.[holding.id] : undefined
  return saved && addsUp(saved.buys, holding) ? saved.buys : null
}

/** The saved purchases brought up to date with a file's trades, if they then add
 *  up. Trades up to `through` are already in; on that last day itself more may
 *  have happened after the file was downloaded, so it is also tried afresh. */
export function continuePurchases(saved: PurchaseBook[string] | undefined, trades: Trade[], holding: Held): Purchase[] | null {
  if (!saved) return null
  const after = openPurchases(trades.filter(t => t.date > saved.through), saved.buys)
  if (after && addsUp(after, holding)) return after
  const again = openPurchases(trades.filter(t => t.date >= saved.through), saved.buys.filter(b => b.date < saved.through))
  return again && addsUp(again, holding) ? again : null
}

export const samePurchases = (a: Purchase[] | null, b: Purchase[] | null) =>
  a !== null && b !== null && a.length === b.length
  && a.every((x, i) => x.date === b[i].date && Math.abs(x.shares - b[i].shares) < 0.001 && Math.abs(x.cost - b[i].cost) < 0.02)
