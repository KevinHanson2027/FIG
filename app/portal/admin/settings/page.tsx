import Link from 'next/link'
import { CircleCheck, CircleX, Server } from 'lucide-react'
import { isArchived } from '@/lib/archive'
import { requireMember } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { graduatedClass, stamp, todayET } from '@/lib/format'
import { createAdminClient, hasServiceRole } from '@/lib/supabase/admin'
import { isEmailConfigured } from '@/lib/email'
import { getOrigin } from '@/lib/accounts'
import { getAccessCode } from '@/lib/accessCode'
import { getSectors, getSettings } from '@/lib/data'
import { Card, NoAccess, PageHeader } from '@/components/portal/ui'
import { GivingForm, GraduationCard, SectorsEditor, SignInCodeCard, SignupForm, type Senior } from './forms'
import { AdminTabs } from '../AdminTabs'
import PortfolioSettingsForm from '@/components/portal/PortfolioSettingsForm'

export const metadata = { title: 'Settings' }

function Check({ ok, label, help }: { ok: boolean; label: string; help: React.ReactNode }) {
  return (
    <li className="ui-list-item" style={{ padding: '10px 0', alignItems: 'flex-start' }}>
      {ok ? <CircleCheck size={18} style={{ color: 'var(--ui-green)', flexShrink: 0 }} /> : <CircleX size={18} style={{ color: 'var(--ui-amber)', flexShrink: 0 }} />}
      <div className="ui-list-main"><div className="ui-list-title">{label}</div><div className="ui-list-sub">{help}</div></div>
    </li>
  )
}

/** Is the secret key set, and does Supabase accept it? */
async function serviceKeyStatus(): Promise<'ok' | 'missing' | 'rejected'> {
  if (!hasServiceRole()) return 'missing'
  try {
    const { error } = await createAdminClient().auth.admin.listUsers({ page: 1, perPage: 1 })
    return error ? 'rejected' : 'ok'
  } catch {
    return 'rejected'
  }
}

export default async function SettingsPage() {
  const { member: me, access } = await requireMember()
  if (!access.isAdmin) return <NoAccess what="Settings are for the co-presidents." />
  const nextClass = graduatedClass(todayET()) + 1
  const supabase = await createClient()
  const [settings, sectors, keyStatus, origin, seniorRes, adminRes, noYearRes, code] = await Promise.all([
    getSettings(), getSectors(true), serviceKeyStatus(), getOrigin(),
    supabase.from('members_directory').select('id, name, sector, title, class_year, headshot_url').eq('status', 'active').lte('class_year', nextClass).order('class_year').order('name'),
    supabase.from('member_roles').select('member_id').eq('role', 'admin'),
    supabase.from('members_directory').select('id', { count: 'exact', head: true }).eq('status', 'active').is('class_year', null),
    getAccessCode(),
  ])
  const adminIds = new Set((adminRes.data ?? []).map(r => r.member_id as string))
  const seniors = ((seniorRes.data ?? []) as Omit<Senior, 'admin'>[]).map(m => ({ ...m, admin: adminIds.has(m.id) }))
  const service = keyStatus === 'ok'
  const email = isEmailConfigured()
  const siteUrlSet = Boolean(process.env.SITE_URL || process.env.NEXT_PUBLIC_SITE_URL)
  const fidelity = settings.portfolio.fidelity ?? null
  const fidelityDate = fidelity ? fidelity.as_of ?? fidelity.imported_at.slice(0, 10) : null
  const fidelityFresh = fidelityDate !== null && Date.parse(`${todayET()}T00:00:00Z`) - Date.parse(`${fidelityDate}T00:00:00Z`) <= 35 * 86_400_000

  return (
    <>
      <PageHeader title="Control Panel" description={`Club-wide settings. The current term (${settings.term.name}) is set automatically.`} />
      <AdminTabs active="settings" />
      <div className="ui-stack">
        <div className="ui-grid ui-grid-2">
          <SignInCodeCard status={code ? { set_at: code.set_at, set_by: code.set_by } : null} ready={hasServiceRole()} />
          <Card title={<><Server size={18} /> System status</>} description="Set in Vercel → Project → Settings → Environment Variables. See SETUP.md.">
            <ul className="ui-list">
              <Check ok={service} label="Account management" help={
                keyStatus === 'ok' ? 'Sign-in links, invites and approvals work.'
                : keyStatus === 'rejected' ? "SUPABASE_SERVICE_ROLE_KEY is set, but Supabase didn't accept it. Copy the secret key again (step 3), then redeploy."
                : 'Add SUPABASE_SERVICE_ROLE_KEY to send sign-in links (step 3).'} />
              <Check ok={siteUrlSet} label="Links in emails" help={siteUrlSet ? `Point to ${origin}.` : `Point to ${origin}. Add SITE_URL (step 3) to use your main address.`} />
              <Check ok={email} label="Outgoing email" help={email ? 'Invites, forgot-password alerts to co-presidents and recruiting emails send automatically.' : 'Optional. Members sign in with the one-time password and then their own password, and forgot-password requests still reach the Inbox. Email adds alerts and automatic emails (step 5).'} />
              <Check ok={email && Boolean(process.env.SITE_OWNER_EMAIL)} label="Website feedback" help={
                !email ? 'Feedback is saved under Control Panel → Website feedback. Set up outgoing email (step 5) to also email it.'
                : process.env.SITE_OWNER_EMAIL ? 'Feedback is saved here and emailed to the website owner (SITE_OWNER_EMAIL).'
                : 'Feedback is saved here and emailed to the co-presidents. Add SITE_OWNER_EMAIL (step 3) to send it to the website owner instead.'} />
              <Check ok={Boolean(process.env.CRON_SECRET)} label="Daily snapshot" help={process.env.CRON_SECRET ? 'Portfolio value is recorded every weekday evening and the database stays awake.' : 'Add CRON_SECRET so the daily job can run (step 6).'} />
              <Check ok={fidelityFresh} label="Holdings from Fidelity" help={
                <>
                  {fidelity
                    ? `Last upload: ${stamp(fidelity.imported_at)}${fidelity.imported_by ? ` by ${fidelity.imported_by}` : ''}. Shares and cost basis as of ${fidelity.label ?? fidelityDate}${fidelityFresh ? '.' : ', over a month ago.'}`
                    : 'Nothing uploaded yet (step 8).'}{' '}
                  <Link href="/portal/portfolio" className="ui-link">Upload a new file from Portfolio</Link>
                </>} />
            </ul>
          </Card>
        </div>
        <div className="ui-grid ui-grid-2">
          <GraduationCard seniors={seniors} nextClass={nextClass} missingYear={noYearRes.count ?? 0} viewerId={me.id} />
          <SignupForm initial={settings.signup} emailReady={service && email} />
        </div>
        <SectorsEditor sectors={sectors} />
        {/* The Performance Group's Settings tab has the portfolio form while that area is in use. */}
        {(isArchived('ppg') || !isArchived('donors')) && (
          <div className="ui-grid ui-grid-2">
            {isArchived('ppg') && <PortfolioSettingsForm initial={settings.portfolio} />}
            {!isArchived('donors') && <GivingForm initial={settings.donations} />}
          </div>
        )}
      </div>
    </>
  )
}
