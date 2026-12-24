// Portfolio → Allocation: how the fund is split between sectors, and how that
// compares with the Dow Jones. Plain math, used on the server and in the browser.
import { PORTFOLIO_LEVEL, type Portfolio } from '@/lib/portfolio'
import { CASH_COLOR, OTHER_COLOR, SECTOR_COLORS, type SliceColor } from '@/lib/viz'

export const CASH = 'Cash'

export type Slice = {
  name: string
  value: number
  /** Share of the whole fund, cash included. */
  weight: number
  color: SliceColor
  /** What's in it, largest first, each with its own share of the fund. */
  holdings: { label: string; weight: number }[]
}

/** Every sector with money in it, largest first, then cash, so the weights add
 *  up to the whole fund. `sectors` is the club's list in its usual order: a
 *  sector's place there decides its color, whatever its size today. */
export function allocation(portfolio: Portfolio, sectors: string[]): Slice[] {
  const slices: Slice[] = portfolio.sectors.filter(s => s.value > 0).map(s => ({
    name: s.sector,
    value: s.value,
    weight: s.weight,
    color: SECTOR_COLORS[sectors.indexOf(s.sector)] ?? OTHER_COLOR,
    holdings: portfolio.positions
      .filter(p => (p.sector ?? PORTFOLIO_LEVEL) === s.sector && (p.value ?? 0) > 0)
      .sort((a, b) => b.value! - a.value!)
      .map(p => ({ label: p.ticker ?? p.name, weight: p.weight ?? 0 })),
  }))
  if (portfolio.cash > 0) {
    slices.push({ name: CASH, value: portfolio.cash, weight: portfolio.cash / portfolio.total, color: CASH_COLOR, holdings: [] })
  }
  return slices
}

/** One company in the Dow: its share of the index and the FIG sector it counts under. */
export type DowStock = { symbol: string; name: string; sector: string; weight: number }

export type Stance = 'Overweight' | 'Underweight' | 'In line'

/** Weights and their difference in percentage points, to one decimal (40.9). */
export type Comparison = { sector: string; fig: number; dow: number; diff: number; stance: Stance }

/** Differences smaller than this many points count as "In line". */
export const IN_LINE = 0.5

const tenths = (points: number) => Math.round(points * 10) / 10

/** Each sector's weight in the fund against its weight in the Dow, from most overweight to most underweight. */
export function compareWithDow(slices: Slice[], dow: DowStock[]): Comparison[] {
  const index = new Map<string, number>()
  for (const s of dow) index.set(s.sector, (index.get(s.sector) ?? 0) + s.weight)
  const fund = new Map(slices.map(s => [s.name, s.weight]))
  return [...new Set([...fund.keys(), ...index.keys()])].map(sector => {
    const fig = tenths((fund.get(sector) ?? 0) * 100)
    const weight = tenths((index.get(sector) ?? 0) * 100)
    // Taken from the rounded weights, so it's what a reader gets by subtracting them.
    const diff = tenths(fig - weight)
    const stance: Stance = diff >= IN_LINE ? 'Overweight' : diff <= -IN_LINE ? 'Underweight' : 'In line'
    return { sector, fig, dow: weight, diff, stance }
  }).sort((a, b) => b.diff - a.diff || b.fig - a.fig)
}

/** Weights in an index that goes by share price, like the Dow: each price over
 *  the sum of them all. Null if one is missing, because that would skew the rest. */
export function priceWeights(symbols: string[], price: (symbol: string) => number | null | undefined): Record<string, number> | null {
  const prices = symbols.map(price)
  if (!prices.length || prices.some(p => !p || !Number.isFinite(p) || p < 0)) return null
  const total = prices.reduce<number>((sum, p) => sum + p!, 0)
  return Object.fromEntries(symbols.map((s, i) => [s, prices[i]! / total]))
}
