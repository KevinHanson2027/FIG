// Portfolio → Allocation: how the fund is split between sectors, and how its
// stocks compare with the Dow Jones U.S. Total Market Index. Plain math, used on
// the server and in the browser.
import { PORTFOLIO_LEVEL, type Portfolio, type Position } from '@/lib/portfolio'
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

/** Shares of one by standard sector: { Energy: 0.04, … }. */
export type SectorMix = Record<string, number>

/** One sector's weight in FIG's stocks and in the index, in percent to one decimal (33.0). */
export type SectorWeight = {
  sector: string
  fig: number
  index: number
  /** In percentage points: above zero FIG is overweight, below it underweight. */
  diff: number
  /** FIG's dollars there, and how many more (or fewer) that is than at the index's weight. */
  value: number
  extra: number
  /** The stocks and funds in it, largest first. */
  tickers: string[]
}

const tenths = (points: number) => Math.round(points * 10) / 10

/** FIG's stocks and funds by standard sector beside the index, counted the way
 *  Fidelity does: bonds and cash stay out, and a fund is split by what it holds.
 *  `mixes` has the sectors of each holding by ticker (lib/benchmark.ts). Those
 *  without one are left out and named in `missing`. */
export function compareWithIndex(positions: Position[], mixes: Record<string, SectorMix>, index: SectorMix) {
  const parts: { sector: string; ticker: string; value: number }[] = []
  const missing: string[] = []
  for (const p of positions) {
    if (p.asset_type === 'bond' || !p.value) continue
    const ticker = p.ticker?.trim().toUpperCase() ?? ''
    if (!mixes[ticker]) { missing.push(ticker || p.name); continue }
    for (const [sector, share] of Object.entries(mixes[ticker])) parts.push({ sector, ticker, value: p.value * share })
  }
  const total = parts.reduce((sum, x) => sum + x.value, 0)
  const rows = [...new Set([...Object.keys(index), ...parts.map(x => x.sector)])].map((sector): SectorWeight => {
    const mine = parts.filter(x => x.sector === sector).sort((a, b) => b.value - a.value)
    const value = mine.reduce((sum, x) => sum + x.value, 0)
    const fig = tenths(total ? (value / total) * 100 : 0), weight = tenths((index[sector] ?? 0) * 100)
    // Taken from the rounded weights, so it's what a reader gets by subtracting them.
    return { sector, fig, index: weight, diff: tenths(fig - weight), value, extra: value - (index[sector] ?? 0) * total, tickers: mine.map(x => x.ticker) }
  })
  return { rows, total, missing }
}
