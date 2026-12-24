'use client'

/** On small screens a list's chart is under it: after picking from the list,
 *  bring the chart into view. */
export function showOnPhone(chart: HTMLElement | null) {
  if (!chart || !window.matchMedia('(max-width: 1200px)').matches) return
  const top = chart.getBoundingClientRect().top
  if (top < 0 || top > window.innerHeight / 2) chart.scrollIntoView({ behavior: 'smooth', block: 'start' })
}
