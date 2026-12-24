'use client'
import { useState } from 'react'
import { Plus, X } from 'lucide-react'
import { addCalendarNote, removeCalendarNote, setFollowedTickers } from '@/app/portal/calendar-actions'
import { day, todayET } from '@/lib/format'
import type { CalendarNote } from '@/lib/types'
import { useMutation } from './feedback'

/** Inside the calendar's Edit window: add dates and follow extra tickers. */
export function CalendarEditor({ notes, watch }: { notes: CalendarNote[]; watch: string[] }) {
  const [date, setDate] = useState(todayET())
  const [title, setTitle] = useState('')
  const [ticker, setTicker] = useState('')
  const { run, pending } = useMutation()

  // Resolves true when saved; errors become a toast.
  const call = (fn: () => Promise<{ ok: boolean; error?: string }>, success: string) => run(async () => {
    const res = await fn()
    if (!res.ok) throw new Error(res.error ?? 'Couldn’t save.')
    return true
  }, { success })

  async function add(e: React.FormEvent) {
    e.preventDefault()
    if (await call(() => addCalendarNote({ date, title }), 'Added to the calendar')) setTitle('')
  }

  async function follow(e: React.FormEvent) {
    e.preventDefault()
    const t = ticker.trim().toUpperCase()
    if (!t) return
    if (await call(() => setFollowedTickers([...watch, t]), `Following ${t} earnings`)) setTicker('')
  }

  return (
    <div className="ui-stack">
      <div>
        <form onSubmit={add} className="ui-row" style={{ alignItems: 'flex-end' }}>
          <div className="ui-field" style={{ flex: '1 1 200px' }}>
            <label htmlFor="cal-title">Add a date</label>
            <input id="cal-title" className="ui-input" required maxLength={80} value={title} onChange={e => setTitle(e.target.value)} placeholder="Guest speaker" />
          </div>
          <div className="ui-field" style={{ flex: '0 0 160px' }}>
            <label htmlFor="cal-date" className="ui-sr-only">Day</label>
            <input id="cal-date" className="ui-input" type="date" required value={date} onChange={e => setDate(e.target.value)} />
          </div>
          <button type="submit" className="ui-btn ui-btn-primary" disabled={pending || !title.trim()}><Plus size={16} /> Add</button>
        </form>
        {notes.length > 0 && (
          <ul className="cal-notes">
            {notes.map(n => (
              <li key={n.id}>
                <span><strong>{n.title}</strong> <span className="ui-muted">· {day(n.date)}</span></span>
                <button type="button" className="ui-btn ui-btn-ghost ui-btn-sm ui-btn-icon" aria-label={`Remove ${n.title}`} disabled={pending}
                  onClick={() => call(() => removeCalendarNote(n.id), 'Removed')}><X size={14} /></button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <form onSubmit={follow} className="ui-field">
        <label htmlFor="cal-ticker">Follow another company’s earnings</label>
        <div className="ui-row">
          <input id="cal-ticker" className="ui-input" style={{ flex: '1 1 120px', width: 'auto', textTransform: 'uppercase' }} maxLength={10} value={ticker} onChange={e => setTicker(e.target.value)} placeholder="Ticker" />
          <button type="submit" className="ui-btn ui-btn-secondary" disabled={pending || !ticker.trim()}>Follow</button>
        </div>
        <span className="ui-hint">FIG’s own holdings are always followed.</span>
        {watch.length > 0 && (
          <div className="ui-chips">
            {watch.map(t => (
              <span key={t} className="ui-chip on" style={{ paddingRight: 4 }}>
                {t}
                <button type="button" className="cal-chip-x" aria-label={`Stop following ${t}`} disabled={pending}
                  onClick={() => call(() => setFollowedTickers(watch.filter(x => x !== t)), `Stopped following ${t}`)}><X size={12} /></button>
              </span>
            ))}
          </div>
        )}
      </form>
    </div>
  )
}
