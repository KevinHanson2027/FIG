import 'server-only'
// Everything on the Dashboard's and the Sector Workspace's calendar, gathered automatically:
//  • earnings dates for every holding (and any extra tickers the club follows)
//  • FOMC decisions, CPI, PPI, the jobs report, JOLTS, GDP and PCE releases
//  • market holidays and early closes
//  • club events (Attendance → events) and dates the PPG adds by hand
import { cache } from 'react'
import { createClient } from '@/lib/supabase/server'
import { getEarningsDates, getEconomicReleases } from '@/lib/market'
import { savedPage } from '@/lib/outside'
import { marketHolidays, parseBeaDates, parseBlsIcs, parseFomc } from '@/lib/schedules'
import type { CalendarNote } from '@/lib/types'

export type CalendarKind = 'earnings' | 'fed' | 'data' | 'market' | 'club'

export type CalendarEvent = {
  date: string
  kind: CalendarKind
  title: string
  detail?: string | null
  time?: string | null
  ticker?: string
  estimate?: boolean
  /** Hand-added dates can be removed. */
  noteId?: string
}

/** Fed and economic-data release dates. Each source fails on its own; BLS
 *  blocks some cloud servers, so Yahoo's economic calendar fills any gaps.
 *  The Dashboard's economy table and calendar share one lookup. */
export const getMacroEvents = cache(async (from: string, to: string): Promise<CalendarEvent[]> => {
  const [fed, bls, bea, yahoo] = await Promise.all([
    savedPage('https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm'),
    savedPage('https://www.bls.gov/schedule/news_release/bls.ics'),
    savedPage('https://apps.bea.gov/API/signup/release_dates.json'),
    getEconomicReleases(from, to).catch(() => []),
  ])
  const events: CalendarEvent[] = []
  for (const m of parseFomc(fed ?? '')) {
    events.push({ date: m.date, kind: 'fed', title: 'FOMC rate decision', time: '2:00 PM',
      detail: m.projections ? 'Statement, new economic projections and press conference' : 'Statement and press conference' })
  }
  for (const r of [...parseBlsIcs(bls ?? ''), ...parseBeaDates(bea ?? '')]) {
    events.push({ date: r.date, kind: 'data', title: r.name, time: r.time, detail: r.detail })
  }
  const listed = new Map(events.map(e => [`${e.date}|${e.title}`, e]))
  for (const r of yahoo) {
    const key = `${r.date}|${r.name}`
    const detail = r.period ? `For ${r.period}` : null
    const same = listed.get(key)
    if (same) { same.detail ??= detail; continue }
    const event: CalendarEvent = { date: r.date, kind: 'data', title: r.name, time: r.time, detail }
    listed.set(key, event)
    events.push(event)
  }
  return events
})

/** The months the calendar covers: two back (what was just reported) and twelve ahead. */
export function calendarWindow(today: string) {
  const [y, m] = today.split('-').map(Number)
  const edge = (months: number, day: number) => new Date(Date.UTC(y, m - 1 + months, day)).toISOString().slice(0, 10)
  return { from: edge(-2, 1), to: edge(13, 0) }
}

export async function getCalendar({ from, to, tickers, notes, sector }: {
  from: string
  to: string
  tickers: string[]
  notes: CalendarNote[]
  /** Also list this sector's own meetings. */
  sector?: string
}) {
  const supabase = await createClient()
  const [first, last] = [from, to].map(d => Number(d.slice(0, 4)))
  const years = Array.from({ length: last - first + 1 }, (_, i) => first + i)
  const [earnings, macro, { data: meetings }] = await Promise.all([
    getEarningsDates(tickers),
    getMacroEvents(from, to),
    supabase.from('meetings').select('id, title, meeting_date, kind, sector').in('kind', sector ? ['event', 'sector'] : ['event']).gte('meeting_date', from).lte('meeting_date', to),
  ])
  const events: CalendarEvent[] = [
    ...earnings.map(e => ({
      date: e.date, kind: 'earnings' as const, title: `${e.symbol} earnings`, ticker: e.symbol, estimate: e.estimate,
      detail: e.estimate ? 'Estimated date' : e.time ? `Reports ${e.time}` : null,
    })),
    ...macro,
    ...years.flatMap(y => marketHolidays(y)).map(h => ({
      date: h.date, kind: 'market' as const, title: h.early ? 'Market closes early' : `Market closed: ${h.name}`, time: h.early ? '1:00 PM' : null,
    })),
    ...(meetings ?? []).filter(m => m.kind === 'event' || m.sector === sector)
      .map(m => ({ date: m.meeting_date as string, kind: 'club' as const, title: m.title as string, detail: m.kind === 'event' ? 'FIG event' : `${m.sector} meeting` })),
    ...notes.map(n => ({ date: n.date, kind: 'club' as const, title: n.title, noteId: n.id })),
  ]
  const order: Record<CalendarKind, number> = { market: 0, fed: 1, data: 2, club: 3, earnings: 4 }
  return events
    .filter(e => e.date >= from && e.date <= to)
    .sort((a, b) => a.date.localeCompare(b.date) || order[a.kind] - order[b.kind] || a.title.localeCompare(b.title))
}
