// Chart colors. They live here and not in components/portal/charts.tsx because
// that file only runs in the browser: a page rendered on the server that reads
// a value from it fails to load.
export const VIZ = {
  series: '#2a78d6',   // categorical slot 1 (FIG / primary series)
  context: '#898781',  // de-emphasis gray for benchmarks
  grid: '#e1e0d9',
  axis: '#c3c2b7',
  label: '#6b7280',
  ink: '#0b0b0b',
  surface: '#ffffff',
}

/** A part of a chart and the text color that reads on it. */
export type SliceColor = { fill: string; ink: string }

/** Portfolio → Allocation: one color per sector, by its place in the club's
 *  list, so a sector keeps its color whatever its size. Every pair stays easy to
 *  tell apart with the common kinds of color blindness. Orange, lavender and
 *  turquoise are pale on white, so always print the names and numbers too. */
export const SECTOR_COLORS: SliceColor[] = [
  { fill: '#d4569b', ink: '#ffffff' }, // Consumers
  { fill: '#f59252', ink: '#0b0b0b' }, // Energy & Utilities
  { fill: '#7d1991', ink: '#ffffff' }, // Financials
  { fill: '#9ba0fe', ink: '#0b0b0b' }, // Fixed Income
  { fill: '#1cc4ae', ink: '#0b0b0b' }, // Healthcare
  { fill: '#777a22', ink: '#ffffff' }, // Industrials & Materials
  { fill: '#8d2f04', ink: '#ffffff' }, // Real Estate
  { fill: '#2a78d6', ink: '#ffffff' }, // Technology
]
/** Funds held for the whole portfolio, and any ninth sector. */
export const OTHER_COLOR: SliceColor = { fill: '#27272a', ink: '#ffffff' }
export const CASH_COLOR: SliceColor = { fill: '#d4d4d8', ink: '#0b0b0b' }

/** Above and below a benchmark's weight. Green and red are only for gains and
 *  losses, and neither of these is a sector's color. */
export const OVERWEIGHT_COLOR = '#334e68'
export const UNDERWEIGHT_COLOR = '#c2620a'
