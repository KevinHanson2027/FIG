'use server'
// "Website feedback" from the portal. Saved for the co-presidents (Control
// Panel → Feedback) and emailed to whoever maintains the site: SITE_OWNER_EMAIL
// if it's set in Vercel, otherwise the co-presidents.
import { revalidatePath } from 'next/cache'
import { assertMember } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient, hasServiceRole } from '@/lib/supabase/admin'
import { brandedEmail, isEmailConfigured, sendEmail } from '@/lib/email'
import { getOrigin } from '@/lib/accounts'
import { FEEDBACK_KINDS, FEEDBACK_MAX, feedbackLabel } from '@/lib/feedback'
import type { FeedbackKind } from '@/lib/types'

export type FeedbackResult = { ok: true } | { ok: false; error: string }

const PER_HOUR = 10

/** The website owner if set, else every active co-president with an email. */
async function recipients(): Promise<{ to: string[]; owner: boolean }> {
  const owner = (process.env.SITE_OWNER_EMAIL ?? '').split(',').map(s => s.trim()).filter(Boolean)
  if (owner.length) return { to: owner, owner: true }
  if (!hasServiceRole()) return { to: [], owner: false }
  const admin = createAdminClient()
  const { data: roles } = await admin.from('member_roles').select('member_id').eq('role', 'admin')
  const ids = [...new Set((roles ?? []).map(r => r.member_id as string))]
  if (!ids.length) return { to: [], owner: false }
  const { data: people } = await admin.from('members_directory').select('email').in('id', ids).eq('status', 'active')
  const to = (people ?? []).map(p => p.email as string | null).filter((e): e is string => !!e)
  return { to: [...new Set(to)], owner: false }
}

export async function sendWebsiteFeedback(input: { kind: FeedbackKind; message: string; page: string }): Promise<FeedbackResult> {
  const { member } = await assertMember()
  const kind = FEEDBACK_KINDS.some(k => k.value === input.kind) ? input.kind : 'change'
  const message = input.message.trim().slice(0, FEEDBACK_MAX)
  const page = input.page.trim().slice(0, 300) || null
  if (message.length < 3) return { ok: false, error: 'Add a few words about what you’d like changed.' }

  if (hasServiceRole()) {
    const since = new Date(Date.now() - 3_600_000).toISOString()
    const { count } = await createAdminClient().from('site_feedback')
      .select('id', { count: 'exact', head: true }).eq('member_id', member.id).gte('created_at', since)
    if ((count ?? 0) >= PER_HOUR) return { ok: false, error: 'You’ve sent a lot of feedback in the last hour. Please try again later.' }
  }

  const supabase = await createClient()
  const { error } = await supabase.from('site_feedback').insert({ member_id: member.id, kind, message, page })
  const saved = !error

  let emailed = false
  const { to, owner } = await recipients()
  if (isEmailConfigured() && to.length) {
    try {
      const { html, text } = brandedEmail({
        heading: `Website feedback: ${feedbackLabel(kind)}`,
        paragraphs: [
          `From ${member.name}${member.email ? ` (${member.email})` : ''}${page ? `, on ${page}` : ''}:`,
          ...message.split(/\n+/).filter(Boolean),
        ],
        // The owner may not be a co-president; the Control Panel is only for them.
        button: saved && !owner ? { label: 'Open feedback in the Control Panel', url: `${await getOrigin()}/portal/admin/feedback` } : undefined,
        footnote: 'Reply to this email to answer them directly.',
      })
      await sendEmail({
        to,
        subject: `FIG website feedback (${feedbackLabel(kind).toLowerCase()}) from ${member.name}`,
        html, text,
        replyTo: member.email ?? undefined,
      })
      emailed = true
    } catch { /* still saved for the Control Panel */ }
  }

  if (!saved && !emailed) {
    return { ok: false, error: 'Feedback couldn’t be saved yet: the database needs its latest update (supabase/schema.sql). Please tell a co-president.' }
  }
  revalidatePath('/portal/admin/feedback')
  return { ok: true }
}
