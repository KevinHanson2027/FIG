// Website feedback: notes from members to whoever maintains the website.
// Client-safe labels shared by the form, the email and the Control Panel.
import type { FeedbackKind } from '@/lib/types'

export const FEEDBACK_KINDS: { value: FeedbackKind; label: string; short: string }[] = [
  { value: 'bug', label: 'Something’s broken', short: 'Bug' },
  { value: 'change', label: 'Change or add something', short: 'Change' },
  { value: 'idea', label: 'Idea', short: 'Idea' },
]

export const feedbackLabel = (kind: FeedbackKind) => FEEDBACK_KINDS.find(k => k.value === kind)?.short ?? 'Change'

export const FEEDBACK_MAX = 4000
