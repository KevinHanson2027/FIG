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
