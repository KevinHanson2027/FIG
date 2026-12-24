// Closed positions: what FIG bought and has since sold (Portfolio → Closed
// positions). The database keeps one row per stock, purchase date and sale
// date, and the tab groups them by stock. Pure functions, shared by the page,
// the table and the Fidelity import.
import { symbolKey } from '@/lib/logos'
import type { AssetType, ClosedTrade, Holding } from '@/lib/types'

type Amounts = Pick<ClosedTrade, 'cost' | 'proceeds'>

/** Fidelity has no cost for two very old sales and counts all they sold for as gain, so this does too. */
export const tradeGain = (t: Amounts) => t.proceeds - (t.cost ?? 0)

export type ClosedTotals = { cost: number; proceeds: number; gain: number; gainPct: number | null }

export function totalsOf(trades: Amounts[]): ClosedTotals {
  const cost = trades.reduce((s, t) => s + (t.cost ?? 0), 0)
  const proceeds = trades.reduce((s, t) => s + t.proceeds, 0)
  return { cost, proceeds, gain: proceeds - cost, gainPct: cost > 0 ? (proceeds - cost) / cost : null }
}

export type ClosedPosition = ClosedTotals & {
  key: string
  symbol: string
  /** The ticker, or the name for bonds and stocks Fidelity lists by CUSIP. */
  label: string
  name: string
  asset_type: AssetType
  first_bought: string | null
  last_sold: string
  /** Newest sale first. */
  trades: ClosedTrade[]
}

export const isCusipSymbol = (symbol: string) => /^[0-9A-Z]{8}[0-9]$/.test(symbol)

/** One entry per stock, most recently sold first. */
export function groupTrades(trades: ClosedTrade[]): ClosedPosition[] {
  const groups = new Map<string, ClosedTrade[]>()
  for (const t of trades) {
    const key = symbolKey(t.symbol)
    const list = groups.get(key)
    if (list) list.push(t)
    else groups.set(key, [t])
  }
  return [...groups.entries()].map(([key, list]) => {
    list.sort((a, b) => b.sold_on.localeCompare(a.sold_on) || (b.acquired_on ?? '').localeCompare(a.acquired_on ?? ''))
    const { symbol, name, asset_type } = list[0]
    const bought = list.map(t => t.acquired_on).filter((d): d is string => d !== null).sort()
    return {
      key, symbol, name, asset_type, label: isCusipSymbol(symbol) ? name : symbol,
      first_bought: bought[0] ?? null, last_sold: list[0].sold_on, trades: list, ...totalsOf(list),
    }
  }).sort((a, b) => b.last_sold.localeCompare(a.last_sold) || a.label.localeCompare(b.label))
}

/** A holding marked as sold in the portal. */
export type SoldHolding = Pick<Holding, 'id' | 'ticker' | 'cusip' | 'name' | 'asset_type' | 'shares' | 'cost_basis' | 'purchased_on' | 'sold_on'>

const DAY = 86_400_000
const at = (day: string) => Date.parse(`${day}T00:00:00Z`)

/** Sold holdings with no sale recorded yet. "Marked as sold" is the date of the
 *  Fidelity file that no longer listed the holding, so the real sale can be
 *  some months earlier. */
export function withoutSale(sold: SoldHolding[], trades: ClosedTrade[]): SoldHolding[] {
  const bySymbol = new Map<string, ClosedTrade[]>()
  for (const t of trades) {
    for (const key of [symbolKey(t.symbol), t.name.trim().toLowerCase()]) bySymbol.set(key, [...(bySymbol.get(key) ?? []), t])
  }
  return sold.filter(h => {
    const symbol = symbolKey(h.ticker ?? h.cusip)
    const list = bySymbol.get(symbol || h.name.trim().toLowerCase()) ?? []
    return !list.some(t => (!h.purchased_on || t.sold_on >= h.purchased_on)
      && (!h.sold_on || Math.abs(at(h.sold_on) - at(t.sold_on)) <= 183 * DAY))
  })
}

/** What FIG paid for a sold holding, from the portal's average cost (bonds are per $100 of face). */
export function holdingCost(h: Pick<SoldHolding, 'asset_type' | 'ticker' | 'shares' | 'cost_basis'>): number | null {
  if (h.cost_basis === null || !Number(h.shares)) return null
  const perUnit = h.asset_type === 'bond' && !h.ticker ? 0.01 : 1
  return Math.round(Number(h.shares) * Number(h.cost_basis) * perUnit * 100) / 100
}
