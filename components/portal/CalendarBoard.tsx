'use client'
// The calendar on the Dashboard and in the Sector Workspace: earnings, Fed
// decisions, economic releases, market holidays and FIG dates. The buttons
// filter it, and clicking a day lists what's on that day.
import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Pencil } from 'lucide-react'
import { weekdayDay } from '@/lib/format'
import type { CalendarEvent, CalendarKind } from '@/lib/calendar'
import type { CalendarNote } from '@/lib/types'
import { CalendarEditor } from './CalendarEditor'
import { Modal } from './Modal'

const KINDS: { id: CalendarKind; label: string }[] = [
  { id: 'earnings', label: 'Earnings' },
  { id: 'fed', label: 'Fed' },
  { id: 'data', label: 'Economic data' },
  { id: 'market', label: 'Market hours' },
  { id: 'club', label: 'FIG' },
]
const WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
/** Roughly how much "Coming up" lists before "Show more". Days are never cut in half. */
const FIRST = 8

const DAY = 86_400_000
const toIso = (t: number) => new Date(t).toISOString().slice(0, 10)
const at = (d: string) => Date.parse(`${d}T00:00:00Z`)

function shiftMonth(month: string, by: number) {
  const [y, m] = month.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 7)
}

/** The days shown for a month: whole weeks, Sunday to Saturday. */
function daysOf(month: string) {
  const first = at(`${month}-01`)
  const last = at(`${shiftMonth(month, 1)}-01`) - DAY
  const days: string[] = []
  for (let t = first - new Date(first).getUTCDay() * DAY; t <= last + (6 - new Date(last).getUTCDay()) * DAY; t += DAY) days.push(toIso(t))
  return days
}

const closed = (e: CalendarEvent) => e.kind === 'market' && e.title.startsWith('Market closed')

/** A word or two for the box in the grid. */
function short(e: CalendarEvent) {
  if (e.kind === 'earnings') return e.ticker ?? e.title
  if (e.kind === 'fed') return 'FOMC'
  if (e.kind === 'market') return closed(e) ? 'Closed' : 'Early close'
  return ({ 'Jobs report': 'Jobs', 'PCE inflation': 'PCE', 'Retail sales': 'Retail' } as Record<string, string>)[e.title] ?? e.title
}

const full = (e: CalendarEvent) => [e.title, e.time, e.detail].filter(Boolean).join(' · ')

function Agenda({ days, events, today }: { days: string[]; events: Map<string, CalendarEvent[]>; today: string }) {
  return (
    <ul className="cal-agenda">
      {days.map(d => (
        <li key={d}>
          <div className="cal-agenda-day">{d === today ? 'Today' : weekdayDay(d)}</div>
          <ul>
            {(events.get(d) ?? []).map((e, i) => (
              <li key={i}>
                <i className={`cal-dot ${e.kind}`} aria-hidden />
                <span>
                  <strong>{e.title}</strong>
                  {(e.time || e.detail) && <span className="cal-agenda-detail">{[e.time, e.detail].filter(Boolean).join(' · ')}</span>}
                </span>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  )
}

export function CalendarBoard({ events, from, to, today, description, edit }: {
  events: CalendarEvent[]
  /** The first and last day loaded, which is how far the arrows go. */
  from: string
  to: string
  today: string
  description?: string
  /** For people who can add dates to it. */
  edit?: { notes: CalendarNote[]; watch: string[] }
}) {
  const thisMonth = today.slice(0, 7)
  const [month, setMonth] = useState(thisMonth)
  const [kind, setKind] = useState<CalendarKind | ''>('')
  const [picked, setPicked] = useState<string | null>(null)
  const [more, setMore] = useState(false)
  const [editing, setEditing] = useState(false)

  const byDay = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>()
    for (const e of events) if (!kind || e.kind === kind) map.set(e.date, [...(map.get(e.date) ?? []), e])
    return map
  }, [events, kind])
  const coming = [...byDay.keys()].filter(d => d >= today).sort()
  let first = 0
  for (let listed = 0; first < coming.length && listed < FIRST; first++) listed += byDay.get(coming[first])!.length
  const title = new Date(at(`${month}-01`)).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', year: 'numeric' })

  return (
    <section className="ui-card" id="calendar">
      <div className="ui-card-head">
        <div>
          <h2>Calendar</h2>
          {description && <p>{description}</p>}
        </div>
        {edit && <button type="button" className="ui-btn ui-btn-ghost ui-btn-sm" onClick={() => setEditing(true)}><Pencil size={15} /> Edit</button>}
      </div>

      <div className="ui-chips card-chips" role="group" aria-label="Show on the calendar">
        <button type="button" className={`ui-chip${kind ? '' : ' on'}`} aria-pressed={!kind} onClick={() => setKind('')}>All</button>
        {KINDS.filter(k => events.some(e => e.kind === k.id)).map(k => (
          <button key={k.id} type="button" className={`ui-chip${kind === k.id ? ' on' : ''}`} aria-pressed={kind === k.id} onClick={() => setKind(kind === k.id ? '' : k.id)}>
            <i className={`cal-dot ${k.id}`} aria-hidden />{k.label}
          </button>
        ))}
      </div>

      <div className="cal">
        <div className="cal-month">
          <div className="cal-bar">
            <h3 aria-live="polite">{title}</h3>
            {month !== thisMonth && <button type="button" className="ui-btn ui-btn-secondary ui-btn-sm" onClick={() => setMonth(thisMonth)}>This month</button>}
            <button type="button" className="ui-btn ui-btn-ghost ui-btn-sm ui-btn-icon" aria-label="Previous month" disabled={month <= from.slice(0, 7)} onClick={() => setMonth(m => shiftMonth(m, -1))}><ChevronLeft size={16} /></button>
            <button type="button" className="ui-btn ui-btn-ghost ui-btn-sm ui-btn-icon" aria-label="Next month" disabled={month >= to.slice(0, 7)} onClick={() => setMonth(m => shiftMonth(m, 1))}><ChevronRight size={16} /></button>
          </div>
          <div className="cal-grid">
            {WEEK.map(d => <div key={d} className="cal-head" aria-hidden>{d}</div>)}
            {daysOf(month).map(d => {
              const list = byDay.get(d) ?? []
              return (
                <button
                  key={d} type="button" aria-pressed={picked === d}
                  className={`cal-day${d.slice(0, 7) !== month ? ' outside' : ''}${d === today ? ' today' : ''}${picked === d ? ' picked' : ''}${list.some(closed) ? ' closed' : ''}`}
                  aria-label={`${weekdayDay(d)}: ${list.length ? list.map(short).join(', ') : 'nothing scheduled'}`}
                  onClick={() => setPicked(picked === d ? null : d)}
                >
                  <span className="cal-num">{Number(d.slice(8))}</span>
                  <span className="cal-chips">
                    {list.slice(0, 3).map((e, i) => <span key={i} className={`cal-chip ${e.kind}${e.estimate ? ' estimate' : ''}`} title={full(e)}>{short(e)}</span>)}
                    {list.length > 3 && <span className="cal-more">+{list.length - 3} more</span>}
                  </span>
                  <span className="cal-dots">{list.slice(0, 6).map((e, i) => <i key={i} className={`cal-dot ${e.kind}`} />)}</span>
                </button>
              )
            })}
          </div>
        </div>

        <div className="cal-side" aria-live="polite">
          <div className="cal-bar">
            <h3>{picked ? weekdayDay(picked) : 'Coming up'}</h3>
            {picked && <button type="button" className="ui-btn ui-btn-ghost ui-btn-sm" onClick={() => setPicked(null)}>Show all</button>}
          </div>
          {picked ? (
            byDay.has(picked) ? <Agenda days={[picked]} events={byDay} today={today} /> : <p className="cal-none">Nothing scheduled.</p>
          ) : coming.length === 0 ? (
            <p className="cal-none">Nothing scheduled yet.</p>
          ) : (
            <>
              <Agenda days={coming.slice(0, more ? 30 : first)} events={byDay} today={today} />
              {coming.length > first && !more && <button type="button" className="ui-btn ui-btn-secondary ui-btn-sm cal-show" onClick={() => setMore(true)}>Show more</button>}
            </>
          )}
        </div>
      </div>

      {edit && (
        <Modal open={editing} onClose={() => setEditing(false)} title="Edit the calendar" description="Everyone in the portal sees these dates.">
          <CalendarEditor notes={edit.notes} watch={edit.watch} />
        </Modal>
      )}
    </section>
  )
}
