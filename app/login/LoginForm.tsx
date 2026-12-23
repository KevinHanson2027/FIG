'use client'
import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeft, CircleCheck } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { checkOneTimePassword, claimAccount, joinFig, requestAccess, requestPasswordReset } from './actions'

// password: school email + password. The first time (or after a reset) the
//   "password" is the one-time password from a co-president, which leads to
// create: choosing their own password.
// forgot: asks the co-presidents for a reset.
// join / request: people who aren't on the roster yet.
type Mode = 'password' | 'create' | 'forgot' | 'join' | 'request'

export default function LoginForm({ next, initialError, sectors, emailEnabled }: {
  next: string
  initialError: string
  sectors: string[]
  emailEnabled: boolean
}) {
  const router = useRouter()
  const [mode, setMode] = useState<Mode>('password')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [oneTime, setOneTime] = useState('') // the one-time password, kept for the create step
  const [firstName, setFirstName] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [name, setName] = useState('')
  const [sector, setSector] = useState('')
  const [req, setReq] = useState({ classYear: '', note: '', website: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(initialError)
  const [notMember, setNotMember] = useState(false)
  const [done, setDone] = useState('')

  const newMember: Mode = emailEnabled ? 'join' : 'request'

  const headings: Record<Mode, { title: string; sub: string }> = {
    password: { title: 'Member Login', sub: 'Sign in with your Fairfield email and password.' },
    create: { title: 'Create your password', sub: `Welcome${firstName ? `, ${firstName}` : ''}! Choose the password you'll use to sign in from now on.` },
    forgot: { title: 'Forgot your password?', sub: "We'll let the co-presidents know. They'll reset it and give you the one-time password, so you can choose a new one." },
    join: { title: 'Join the member portal', sub: `${email} isn't on the roster yet. Tell us who you are. You'll pick your roles next, and a co-president will approve you.` },
    request: { title: 'Request access', sub: "Tell us who you are. Once a co-president approves you, you'll be able to sign in." },
  }

  function switchTo(m: Mode) {
    setMode(m)
    setError('')
    setNotMember(false)
    setDone('')
  }

  async function run(fn: () => Promise<void>) {
    setBusy(true)
    setError('')
    setNotMember(false)
    try { await fn() } catch { setError('Something went wrong. Please try again.') }
    setBusy(false)
  }

  async function signInWith(pw: string) {
    const { error } = await createClient().auth.signInWithPassword({ email: email.trim(), password: pw })
    if (error) return error.message
    router.replace(next)
    router.refresh()
    return null
  }

  const signIn = (e: React.FormEvent) => { e.preventDefault(); run(async () => {
    const problem = await signInWith(password)
    if (!problem) return
    if (!/invalid login/i.test(problem)) return setError(problem)
    // Not their password. Is it the one-time password from a co-president?
    const res = await checkOneTimePassword({ email, code: password })
    if (res.status === 'create') {
      setOneTime(password)
      setFirstName(res.firstName)
      setPassword('')
      switchTo('create')
    } else if (res.status === 'error') {
      setError(res.message)
      setNotMember(Boolean(res.notMember))
    } else {
      setError('That email and password don’t match.')
    }
  }) }

  const create = (e: React.FormEvent) => { e.preventDefault(); run(async () => {
    if (newPassword.length < 8) return setError('Choose a password with at least 8 characters.')
    if (newPassword !== confirm) return setError("The passwords don't match.")
    const res = await claimAccount({ email, code: oneTime, password: newPassword })
    if (!res.ok) {
      setError(res.message)
      setNotMember(Boolean(res.notMember))
      return
    }
    const problem = await signInWith(newPassword)
    if (problem) {
      // The password is saved; only the sign-in itself failed (e.g. busy Wi-Fi).
      switchTo('password')
      setError('Your password is saved. Sign in with it to continue.')
    }
  }) }

  const forgot = (e: React.FormEvent) => { e.preventDefault(); run(async () => {
    const res = await requestPasswordReset(email)
    if (res.ok) setDone(res.message)
    else setError(res.message)
  }) }

  const join = (e: React.FormEvent) => { e.preventDefault(); run(async () => {
    const res = await joinFig({ email, name, sector })
    if (res.ok) setDone(res.message)
    else setError(res.message)
  }) }

  const request = (e: React.FormEvent) => { e.preventDefault(); run(async () => {
    const res = await requestAccess({ name, email, sector, ...req })
    if (res.ok) setDone(res.message)
    else setError(res.message)
  }) }

  const h = headings[mode]
  const emailField = (id: string, autoFocus = true) => (
    <div className="ui-field">
      <label htmlFor={id}>Fairfield email</label>
      <input id={id} className="ui-input" type="email" autoComplete="email" required autoFocus={autoFocus}
        value={email} onChange={e => setEmail(e.target.value)} placeholder="first.last@student.fairfield.edu" />
    </div>
  )
  const nameAndSector = (
    <>
      <div className="ui-field">
        <label htmlFor="j-name">Full name</label>
        <input id="j-name" className="ui-input" required maxLength={120} autoComplete="name" value={name} onChange={e => setName(e.target.value)} autoFocus />
      </div>
      <div className="ui-field">
        <label htmlFor="j-sector">Your sector / team</label>
        <select id="j-sector" className="ui-select" required value={sector} onChange={e => setSector(e.target.value)}>
          <option value="" disabled>Choose…</option>
          {sectors.map(s => <option key={s}>{s}</option>)}
        </select>
      </div>
    </>
  )
  const submit = (label: string, busyLabel: string) => (
    <button type="submit" className="ui-btn ui-btn-primary ui-btn-block" disabled={busy} style={{ height: 44 }}>{busy ? busyLabel : label}</button>
  )
  const back = <button type="button" className="login-back" onClick={() => switchTo('password')}><ArrowLeft size={16} /> Back to sign in</button>

  return (
    <div className="login-page">
      <div className="login-card">
        <div className="login-logo">
          <Link href="/" aria-label="Back to the FIG website">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/Website Assets/Logos/FIG Logo.png" alt="Fairfield Investment Group" />
          </Link>
          <h1>{h.title}</h1>
          <p>{h.sub}</p>
        </div>

        {error && (
          <div className="login-error" role="alert">
            {error}
            {notMember && <> <button type="button" className="login-text-btn" onClick={() => switchTo(newMember)}>New to FIG? Request access</button></>}
          </div>
        )}

        {done ? (
          <div className="login-done" role="status">
            <CircleCheck size={28} />
            <p>{done}</p>
            <button type="button" className="ui-btn ui-btn-secondary ui-btn-block" onClick={() => switchTo('password')}>Back to sign in</button>
          </div>
        ) : mode === 'password' ? (
          <form onSubmit={signIn} className="ui-form">
            {emailField('email')}
            <div className="ui-field">
              <div className="ui-spread">
                <label htmlFor="password" className="ui-label">Password</label>
                <button type="button" className="login-text-btn" onClick={() => switchTo('forgot')}>Forgot password?</button>
              </div>
              <input id="password" className="ui-input" type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} />
            </div>
            {submit('Sign in', 'Signing in…')}
            <p className="login-alt">
              <span>First time? Use the one-time password from a co-president. You&apos;ll choose your own password next.</span>
            </p>
          </form>
        ) : mode === 'create' ? (
          <form onSubmit={create} className="ui-form">
            <div className="ui-field">
              <label htmlFor="new-pw">New password</label>
              <input id="new-pw" className="ui-input" type="password" autoComplete="new-password" required minLength={8} autoFocus
                value={newPassword} onChange={e => setNewPassword(e.target.value)} />
              <span className="ui-hint">At least 8 characters.</span>
            </div>
            <div className="ui-field">
              <label htmlFor="new-pw2">Confirm password</label>
              <input id="new-pw2" className="ui-input" type="password" autoComplete="new-password" required
                value={confirm} onChange={e => setConfirm(e.target.value)} />
            </div>
            {/* Lets password managers save the new password under this email. */}
            <input type="email" autoComplete="username" value={email} readOnly hidden />
            {submit('Save password and sign in', 'Saving…')}
            {back}
          </form>
        ) : mode === 'forgot' ? (
          <form onSubmit={forgot} className="ui-form">
            {emailField('forgot-email')}
            {submit('Notify a co-president', 'Sending…')}
            {back}
          </form>
        ) : mode === 'join' ? (
          <form onSubmit={join} className="ui-form">
            {nameAndSector}
            {submit('Create my account', 'Creating…')}
            <button type="button" className="login-back" onClick={() => switchTo('password')}><ArrowLeft size={16} /> Use a different email</button>
          </form>
        ) : (
          <form onSubmit={request} className="ui-form">
            {emailField('r-email', false)}
            {nameAndSector}
            <div className="ui-field">
              <label htmlFor="r-year">Graduation year</label>
              <input id="r-year" className="ui-input" inputMode="numeric" pattern="20[0-9]{2}" placeholder="2028" value={req.classYear} onChange={e => setReq(r => ({ ...r, classYear: e.target.value }))} />
            </div>
            <div className="ui-field">
              <label htmlFor="r-note">Your role in FIG <span className="ui-muted">(optional)</span></label>
              <textarea id="r-note" className="ui-textarea" rows={3} maxLength={2000} placeholder="e.g. Consumers analyst, PPG member" value={req.note} onChange={e => setReq(r => ({ ...r, note: e.target.value }))} />
            </div>
            <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden className="ui-sr-only" value={req.website} onChange={e => setReq(r => ({ ...r, website: e.target.value }))} />
            {submit('Send request', 'Sending…')}
            {back}
          </form>
        )}

        <div className="login-footer">
          <p>Not a member yet? <Link href="/get-involved" className="ui-link">See how to join FIG</Link></p>
        </div>
      </div>
    </div>
  )
}
