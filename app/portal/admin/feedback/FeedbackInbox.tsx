'use client'
// Control Panel → Website feedback. "Copy open feedback" puts every open
// request on the clipboard as plain text, ready to paste into an AI assistant
// or an email to whoever maintains the site.
import { useState } from 'react'
import { Check, Copy, Inbox, RotateCcw, Trash2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { feedbackLabel } from '@/lib/feedback'
import { dateTime, shortDate } from '@/lib/format'
import type { SiteFeedback } from '@/lib/types'
import { must, useConfirm, useMutation, useToast } from '@/components/portal/feedback'
import { Badge, EmptyState } from '@/components/portal/ui'

export type FeedbackRow = SiteFeedback & { from: string; email: string | null }

type View = 'open' | 'done' | 'all'
const VIEWS: { value: View; label: string }[] = [
  { value: 'open', label: 'Open' },
  { value: 'done', label: 'Done' },
  { value: 'all', label: 'All' },
]

const TONE = { bug: 'red', change: 'blue', idea: 'amber' } as const

/** Plain text for the clipboard, oldest first so requests read in order. */
function asText(items: FeedbackRow[]) {
  const list = [...items].reverse()
  const lines = [`FIG website feedback: ${list.length} open request${list.length === 1 ? '' : 's'}`, '']
  list.forEach((f, i) => {
    lines.push(`${i + 1}. [${feedbackLabel(f.kind)}]${f.page ? ` ${f.page}` : ''} (${f.from}, ${shortDate(f.created_at)})`)
    for (const line of f.message.split(/\r?\n/)) lines.push(`   ${line}`)
    lines.push('')
  })
  return lines.join('\n').trimEnd() + '\n'
}

export default function FeedbackInbox({ items }: { items: FeedbackRow[] }) {
  const [view, setView] = useState<View>('open')
  const { run } = useMutation()
  const confirm = useConfirm()
  const toast = useToast()
  const open = items.filter(i => i.status === 'open')
  const shown = view === 'all' ? items : items.filter(i => i.status === view)

  async function setStatus(f: FeedbackRow, status: 'open' | 'done') {
    await run(async () => must(await createClient().from('site_feedback').update({ status }).eq('id', f.id)),
      { success: status === 'done' ? 'Marked done' : 'Reopened' })
  }

  async function remove(f: FeedbackRow) {
    if (!(await confirm({ title: 'Delete this feedback?', body: 'It is removed for good. Mark it done instead to keep a record.', confirmLabel: 'Delete', danger: true }))) return
    await run(async () => must(await createClient().from('site_feedback').delete().eq('id', f.id)), { success: 'Deleted' })
  }

  async function copyOpen() {
    try {
      await navigator.clipboard.writeText(asText(open))
      toast.success(`Copied ${open.length} open request${open.length === 1 ? '' : 's'}`)
    } catch {
      toast.error('Your browser blocked copying. Select the text and copy it instead.')
    }
  }

  return (
    <section className="ui-card">
      <div className="ui-card-head" style={{ flexWrap: 'wrap' }}>
        <div className="ui-seg" role="radiogroup" aria-label="Show">
          {VIEWS.map(v => {
            const n = v.value === 'open' ? open.length : v.value === 'done' ? items.length - open.length : items.length
            return (
              <button key={v.value} type="button" role="radio" aria-checked={view === v.value} className={view === v.value ? 'on' : undefined} onClick={() => setView(v.value)}>
                {v.label} ({n})
              </button>
            )
          })}
        </div>
        <button type="button" className="ui-btn ui-btn-secondary ui-btn-sm" disabled={!open.length} onClick={copyOpen}>
          <Copy size={15} /> Copy open feedback
        </button>
      </div>

      {shown.length === 0 ? (
        <EmptyState icon={<Inbox size={22} />} title={view === 'open' ? 'No open feedback' : view === 'done' ? 'Nothing marked done yet' : 'No feedback yet'}>
          Members send feedback from the Website feedback button at the bottom of the portal sidebar.
        </EmptyState>
      ) : (
        <ul className="ui-list">
          {shown.map(f => (
            <li key={f.id} className="ui-list-item feedback-item" style={{ alignItems: 'flex-start' }}>
              <div className="ui-list-main">
                <div className="ui-list-title" style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                  <Badge tone={TONE[f.kind]}>{feedbackLabel(f.kind)}</Badge>
                  {f.status === 'done' && <Badge tone="green">Done</Badge>}
                  <span>{f.from}</span>
                  {f.page && <span className="ui-muted" style={{ fontWeight: 400 }}>on {f.page}</span>}
                </div>
                <p className="feedback-message">{f.message}</p>
                <div className="ui-list-sub">
                  <span title={dateTime(f.created_at)}>{shortDate(f.created_at)}</span>
                  {f.email && <> · <a href={`mailto:${f.email}?subject=${encodeURIComponent('Your FIG website feedback')}`}>Reply by email</a></>}
                </div>
              </div>
              {f.status === 'open' ? (
                <button type="button" className="ui-btn ui-btn-secondary ui-btn-sm" onClick={() => setStatus(f, 'done')}><Check size={15} /> Done</button>
              ) : (
                <button type="button" className="ui-btn ui-btn-ghost ui-btn-sm" onClick={() => setStatus(f, 'open')}><RotateCcw size={15} /> Reopen</button>
              )}
              <button type="button" className="ui-btn ui-btn-ghost ui-btn-sm ui-btn-icon" aria-label="Delete feedback" onClick={() => remove(f)}><Trash2 size={15} /></button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
