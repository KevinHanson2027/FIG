// "Forgot password?" requests waiting for a co-president. They live in the
// server-only email_link_log table (no schema change needed): a request is a
// 'reset_request' row, and resetting or dismissing it adds a 'reset_handled'
// row. The daily job clears rows older than 7 days, so a request nobody
// answers expires and the member can simply ask again.
import 'server-only'
import { createAdminClient, hasServiceRole } from '@/lib/supabase/admin'

export const RESET_REQUEST = 'reset_request'
export const RESET_HANDLED = 'reset_handled'

export type PendingReset = { email: string; requested_at: string }

/** Requests with no reset or dismissal after them, newest first. */
export async function getPendingResets(): Promise<PendingReset[]> {
  if (!hasServiceRole()) return []
  const { data, error } = await createAdminClient()
    .from('email_link_log')
    .select('email, purpose, sent_at')
    .in('purpose', [RESET_REQUEST, RESET_HANDLED])
    .order('sent_at', { ascending: true })
  if (error || !data) return []
  // Oldest first, so each email ends up with its latest state.
  const latest = new Map<string, PendingReset | null>()
  for (const r of data) latest.set(r.email, r.purpose === RESET_REQUEST ? { email: r.email, requested_at: r.sent_at } : null)
  return [...latest.values()]
    .filter((r): r is PendingReset => r !== null)
    .sort((a, b) => b.requested_at.localeCompare(a.requested_at))
}

export async function markResetHandled(email: string) {
  if (!hasServiceRole()) return
  await createAdminClient().from('email_link_log').insert({ email: email.trim().toLowerCase(), purpose: RESET_HANDLED })
}
