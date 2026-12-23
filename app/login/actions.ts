'use server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient, hasServiceRole } from '@/lib/supabase/admin'
import { brandedEmail, isEmailConfigured, sendEmail } from '@/lib/email'
import { deliverSignInLink, ensureMemberLink, getOrigin } from '@/lib/accounts'
import { codeMatches, getAccessCode } from '@/lib/accessCode'
import { RESET_REQUEST, markResetHandled } from '@/lib/passwordResets'
import type { SignupSettings } from '@/lib/types'

type Result = { ok: boolean; message: string }

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

async function signupSettings(): Promise<SignupSettings> {
  const { data } = await createAdminClient().from('settings').select('value').eq('key', 'signup').maybeSingle()
  return { open: true, domains: [], ...(data?.value as Partial<SignupSettings> | undefined) }
}

function domainAllowed(email: string, domains: string[]) {
  if (!domains.length) return true
  const d = email.split('@')[1] ?? ''
  return domains.some(x => d === x.toLowerCase() || d.endsWith(`.${x.toLowerCase()}`))
}

const LINK_EMAILS = ['sign_in', 'apply'] // email_link_log purposes that are emails we sent

/** Too many emails to one address, or overall, in a short time? */
async function rateLimited(email: string) {
  const admin = createAdminClient()
  const [recent, hourly] = await Promise.all([
    admin.from('email_link_log').select('sent_at').eq('email', email).in('purpose', LINK_EMAILS).gte('sent_at', new Date(Date.now() - 60_000).toISOString()).limit(1),
    admin.from('email_link_log').select('sent_at', { count: 'exact', head: true }).in('purpose', LINK_EMAILS).gte('sent_at', new Date(Date.now() - 3_600_000).toISOString()),
  ])
  if (recent.data?.length) return 'A link was just sent. Please wait a minute before asking for another.'
  if ((hourly.count ?? 0) > 60) return 'Too many sign-in emails right now. Please try again later.'
  return null
}

async function logEmail(email: string, purpose: string) {
  await createAdminClient().from('email_link_log').insert({ email, purpose })
}

/** Wrong one-time passwords are limited per email and overall, so the code
 *  can't be guessed. */
async function codeAttemptsBlocked(email: string) {
  const admin = createAdminClient()
  const since = (ms: number) => new Date(Date.now() - ms).toISOString()
  const [mine, all] = await Promise.all([
    admin.from('email_link_log').select('sent_at', { count: 'exact', head: true }).eq('purpose', 'code_fail').eq('email', email).gte('sent_at', since(15 * 60_000)),
    admin.from('email_link_log').select('sent_at', { count: 'exact', head: true }).eq('purpose', 'code_fail').gte('sent_at', since(3_600_000)),
  ])
  if ((mine.count ?? 0) >= 5) return 'Too many tries. Wait 15 minutes, or use “Forgot password?” to ask a co-president.'
  if ((all.count ?? 0) >= 200) return 'Too many tries right now. Please try again in a little while.'
  return null
}

const passwordProblem = (message?: string) =>
  message && /password/i.test(message) ? message : 'We couldn’t save your password. Please try again, or tell a co-president.'

const WRONG = 'That email and password don’t match.'

type Verified = { ok: true; email: string; member: { id: string; name: string; user_id: string | null } }
type NotVerified = { ok: false; message: string; wrong?: boolean; notMember?: boolean }

/** Is this the one-time password, for a member who may use it right now?
 *  Members use the semester's shared one-time password, but only while they
 *  have no password of their own (new, or reset by a co-president), so the
 *  code can't open an account that's set up. Co-presidents never use the
 *  shared one; they use a personal code another co-president made for them. */
async function verifyOneTimePassword(rawEmail: string, code: string): Promise<Verified | NotVerified> {
  const email = rawEmail.trim().toLowerCase()
  if (!EMAIL.test(email) || !code) return { ok: false, wrong: true, message: WRONG }
  if (!hasServiceRole()) return { ok: false, message: "Sign-in isn't fully set up yet. Please tell a co-president." }
  const blocked = await codeAttemptsBlocked(email)
  if (blocked) return { ok: false, message: blocked }

  const admin = createAdminClient()
  const { data: member } = await admin.from('members_directory').select('id, name, status, user_id').eq('email', email).maybeSingle()
  const isAdmin = member
    ? Boolean((await admin.from('member_roles').select('id').eq('member_id', member.id).eq('role', 'admin').limit(1).maybeSingle()).data)
    : false
  const meta = member?.user_id ? ((await admin.auth.admin.getUserById(member.user_id)).data.user?.user_metadata ?? {}) : {}

  let stored: string | null
  if (isAdmin) {
    const fresh = typeof meta.reset_expires === 'string' && Date.parse(meta.reset_expires) > Date.now()
    stored = fresh && typeof meta.reset_code === 'string' ? meta.reset_code : null
  } else {
    stored = (await getAccessCode())?.hash ?? null
  }
  if (!stored) return { ok: false, wrong: true, message: WRONG }
  if (!codeMatches(code, stored)) {
    await admin.from('email_link_log').insert({ email, purpose: 'code_fail' })
    return { ok: false, wrong: true, message: WRONG }
  }

  // The code is right, so it's safe to say why it can't be used.
  if (!member) return { ok: false, notMember: true, message: `We couldn't find ${email} on the roster.` }
  if (member.status === 'pending') return { ok: false, message: 'Your application is waiting for a co-president. Sign in with the one-time password once you’re approved.' }
  if (member.status === 'alumni') return { ok: false, message: 'That membership is archived. Please contact a co-president.' }
  if (meta.password_set) return { ok: false, message: 'You’ve already chosen a password. Sign in with it, or use “Forgot password?” to have a co-president reset it.' }
  return { ok: true, email, member: { id: member.id, name: member.name, user_id: member.user_id } }
}

export type CheckResult =
  | { status: 'create'; firstName: string }   // right one-time password: choose a password next
  | { status: 'wrong' }                        // just a wrong password
  | { status: 'error'; message: string; notMember?: boolean }

/** Called when a normal sign-in fails: was the "password" really the one-time password? */
export async function checkOneTimePassword(input: { email: string; code: string }): Promise<CheckResult> {
  const v = await verifyOneTimePassword(input.email, input.code)
  if (v.ok) return { status: 'create', firstName: v.member.name.split(' ')[0] }
  if (v.wrong) return { status: 'wrong' }
  return { status: 'error', message: v.message, notMember: v.notMember }
}

export type ClaimResult = { ok: true } | { ok: false; message: string; notMember?: boolean }

/** After signing in with the one-time password: save the member's own
 *  password. The browser then signs in with it. */
export async function claimAccount(input: { email: string; code: string; password: string }): Promise<ClaimResult> {
  if (input.password.length < 8) return { ok: false, message: 'Choose a password with at least 8 characters.' }
  const v = await verifyOneTimePassword(input.email, input.code)
  if (!v.ok) return { ok: false, message: v.wrong ? 'That one-time password no longer works. Go back and sign in again.' : v.message, notMember: v.notMember }
  const { email } = v
  const admin = createAdminClient()

  let userId = v.member.user_id
  if (!userId) {
    // First time: create their login with the password they chose.
    const created = await admin.auth.admin.createUser({ email, password: input.password, email_confirm: true, user_metadata: { password_set: true } })
    if (created.data.user) {
      await ensureMemberLink(created.data.user.id, email)
      await markResetHandled(email)
      return { ok: true }
    }
    if (!/already|exists|registered/i.test(created.error?.message ?? '')) return { ok: false, message: passwordProblem(created.error?.message) }
    // A login from an earlier invite that never got linked. Generating a
    // link looks it up without sending anything.
    const found = await admin.auth.admin.generateLink({ type: 'recovery', email })
    userId = found.data.user?.id ?? null
    if (!userId) return { ok: false, message: 'We couldn’t set up your login. Please tell a co-president.' }
  }

  const { data: existing } = await admin.auth.admin.getUserById(userId)
  if (!existing.user) return { ok: false, message: 'We couldn’t find your login. Please tell a co-president.' }
  if (existing.user.user_metadata?.password_set) {
    return { ok: false, message: 'You’ve already chosen a password. Sign in with it, or use “Forgot password?”.' }
  }
  const { error } = await admin.auth.admin.updateUserById(userId, {
    email, // keep the login's email in step with the roster
    password: input.password,
    email_confirm: true,
    // A personal reset code works once (null removes the key).
    user_metadata: { ...existing.user.user_metadata, password_set: true, reset_code: null, reset_expires: null },
  })
  if (error) return { ok: false, message: passwordProblem(error.message) }
  await ensureMemberLink(userId, email)
  await markResetHandled(email)
  return { ok: true }
}

/** "Forgot password?": asks the co-presidents for a reset. The request shows
 *  in their Control Panel Inbox (and is emailed to them when email is set up).
 *  They reset it there and give the member the one-time password. */
export async function requestPasswordReset(rawEmail: string): Promise<Result> {
  const email = rawEmail.trim().toLowerCase()
  if (!EMAIL.test(email)) return { ok: false, message: 'Please enter your school email.' }
  if (!hasServiceRole()) return { ok: false, message: 'Please ask a co-president to reset your password.' }
  const admin = createAdminClient()
  const since = (ms: number) => new Date(Date.now() - ms).toISOString()
  const sent: Result = { ok: true, message: 'A co-president will reset your password and give you the one-time password. Then sign in with your school email and that password, and you’ll choose a new one.' }

  const [mine, all] = await Promise.all([
    admin.from('email_link_log').select('sent_at', { count: 'exact', head: true }).eq('purpose', RESET_REQUEST).eq('email', email).gte('sent_at', since(10 * 60_000)),
    admin.from('email_link_log').select('sent_at', { count: 'exact', head: true }).eq('purpose', RESET_REQUEST).gte('sent_at', since(3_600_000)),
  ])
  if ((mine.count ?? 0) > 0) return sent // already asked a moment ago
  if ((all.count ?? 0) >= 30) return { ok: false, message: 'Too many requests right now. Please ask a co-president directly.' }

  const { data: m } = await admin.from('members_directory').select('id, name, status, user_id').eq('email', email).maybeSingle()
  if (!m) return { ok: false, message: `We couldn't find ${email} on the roster. Check the spelling, or ask a co-president.` }
  if (m.status === 'alumni') return { ok: false, message: 'That membership is archived. Please contact a co-president.' }
  if (m.status === 'pending') return { ok: false, message: 'Your application is still waiting for a co-president.' }
  const { data: adminIds } = await admin.from('member_roles').select('member_id').eq('role', 'admin')
  const ids = (adminIds ?? []).map(r => r.member_id as string)
  if (!m.user_id && !ids.includes(m.id)) {
    return { ok: false, message: 'You haven’t set up your account yet. Sign in with your school email and the one-time password from a co-president.' }
  }

  await admin.from('email_link_log').insert({ email, purpose: RESET_REQUEST })

  if (isEmailConfigured()) {
    try {
      const { data: leaders } = await admin.from('members_directory').select('email').in('id', ids.filter(id => id !== m.id)).eq('status', 'active').not('email', 'is', null)
      const to = (leaders ?? []).map(l => l.email as string)
      if (to.length) {
        const origin = await getOrigin()
        await sendEmail({
          to,
          subject: `${m.name} needs a password reset`,
          ...brandedEmail({
            heading: 'Password reset request',
            paragraphs: [`${m.name} (${email}) forgot their password for the member portal.`, 'Open the Control Panel Inbox and click Reset password. It tells you what to give them.'],
            button: { label: 'Open the Inbox', url: `${origin}/portal/admin` },
          }),
        })
      }
    } catch (e) {
      console.error('reset notification failed', e)
    }
  }
  return sent
}

/** Someone not on the roster creates an account: their application waits
 *  for a co-president, and they verify their email to start onboarding. */
export async function joinFig(input: { email: string; name: string; sector: string }): Promise<Result> {
  const email = input.email.trim().toLowerCase()
  const name = input.name.trim()
  if (!EMAIL.test(email) || !name || name.length > 120) return { ok: false, message: 'Please enter your name and school email.' }
  if (!hasServiceRole() || !isEmailConfigured()) return { ok: false, message: 'Self sign-up isn’t available yet. Use “Request access” instead.' }

  const settings = await signupSettings()
  if (!settings.open) return { ok: false, message: 'New member sign-up is closed right now.' }
  if (!domainAllowed(email, settings.domains)) return { ok: false, message: 'Please use your school email address.' }
  const limited = await rateLimited(email)
  if (limited) return { ok: false, message: limited }

  const admin = createAdminClient()
  const { data: sector } = await admin.from('sectors').select('name').eq('name', input.sector).eq('is_active', true).maybeSingle()
  if (!sector) return { ok: false, message: 'Please choose your sector.' }

  const { data: existing } = await admin.from('members_directory').select('id').eq('email', email).maybeSingle()
  if (!existing) {
    const { error } = await admin.from('members_directory').insert({ name, email, sector: sector.name, status: 'pending', is_public: false, sort_order: 50 })
    if (error) return { ok: false, message: 'Something went wrong creating your account. Please try again.' }
  }

  try {
    await deliverSignInLink({ name, email, onboarded_at: null }, 'apply')
    await logEmail(email, 'apply')
    return { ok: true, message: `Almost there! We sent a link to ${email} — open it to confirm your email and finish setting up.` }
  } catch (e) {
    console.error('apply link failed', e)
    return { ok: false, message: "We couldn't send the email. Please try again in a minute." }
  }
}

/** Fallback when email isn't configured: an application without an
 *  account; a co-president approves it and shares a sign-up link. */
export async function requestAccess(input: {
  name: string
  email: string
  sector: string
  classYear: string
  note: string
  website: string // honeypot: real people leave it empty
}): Promise<Result> {
  if (input.website) return { ok: true, message: 'Thanks! A co-president will review your request.' }
  const hasCode = Boolean(await getAccessCode())
  const supabase = await createClient()
  const { error } = await supabase.rpc('request_access', {
    p_name: input.name,
    p_email: input.email,
    p_sector: input.sector,
    p_class_year: input.classYear ? Number(input.classYear) : null,
    p_note: input.note || null,
  })
  if (error) {
    if (/already on the roster/i.test(error.message)) {
      return { ok: false, message: hasCode ? "You're already on the roster. Go back and sign in with your school email and the one-time password from a co-president." : "You're already on the roster. Ask a co-president to help you sign in." }
    }
    return { ok: false, message: error.message }
  }
  return {
    ok: true,
    message: hasCode
      ? 'Thanks! Once a co-president approves you, sign in with your school email and the one-time password they give you.'
      : 'Thanks! A co-president will review your request and help you set up your account.',
  }
}
