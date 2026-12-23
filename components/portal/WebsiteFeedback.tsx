'use client'
// The "Website feedback" form, opened from the sidebar. It goes to whoever
// maintains the website (see app/portal/feedback-actions.ts).
import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { Send } from 'lucide-react'
import { FEEDBACK_KINDS, FEEDBACK_MAX } from '@/lib/feedback'
import type { FeedbackKind } from '@/lib/types'
import { sendWebsiteFeedback } from '@/app/portal/feedback-actions'
import { Modal } from './Modal'
import { useMutation } from './feedback'

export function WebsiteFeedback({ open, onClose }: { open: boolean; onClose: () => void }) {
  const pathname = usePathname()
  const [kind, setKind] = useState<FeedbackKind>('change')
  const [page, setPage] = useState('')
  const [message, setMessage] = useState('')
  const { run, pending } = useMutation()

  // Start "Where?" at the page they were on.
  useEffect(() => { if (open) setPage(pathname) }, [open, pathname])

  async function send(e: React.FormEvent) {
    e.preventDefault()
    const ok = await run(async () => {
      const r = await sendWebsiteFeedback({ kind, message, page })
      if (!r.ok) throw new Error(r.error)
      return true
    }, { success: 'Thanks! Your feedback was sent.', refresh: false })
    if (ok) { setMessage(''); setKind('change'); onClose() }
  }

  return (
    <Modal open={open} onClose={onClose} title="Website feedback"
      description="Something broken, missing or worth changing? This goes straight to the person who maintains the website."
      footer={<>
        <button type="button" className="ui-btn ui-btn-secondary" onClick={onClose}>Cancel</button>
        <button type="submit" form="website-feedback" className="ui-btn ui-btn-primary" disabled={pending || message.trim().length < 3}>
          <Send size={15} /> {pending ? 'Sending…' : 'Send feedback'}
        </button>
      </>}>
      <form id="website-feedback" onSubmit={send} className="ui-form">
        <div className="ui-field">
          <span className="ui-label">What kind?</span>
          <div className="ui-seg" role="radiogroup" aria-label="Kind of feedback">
            {FEEDBACK_KINDS.map(k => (
              <button key={k.value} type="button" role="radio" aria-checked={kind === k.value} className={kind === k.value ? 'on' : undefined} onClick={() => setKind(k.value)}>
                {k.label}
              </button>
            ))}
          </div>
        </div>
        <div className="ui-field">
          <label htmlFor="fb-page">Where?</label>
          <input id="fb-page" className="ui-input" maxLength={300} value={page} onChange={e => setPage(e.target.value)} placeholder="Page or feature, e.g. Placements page" />
        </div>
        <div className="ui-field">
          <label htmlFor="fb-message">What should change?</label>
          <textarea id="fb-message" className="ui-textarea" rows={6} maxLength={FEEDBACK_MAX} required value={message} onChange={e => setMessage(e.target.value)}
            placeholder="Describe what you saw or what you'd like. Links and examples help." />
        </div>
      </form>
    </Modal>
  )
}
