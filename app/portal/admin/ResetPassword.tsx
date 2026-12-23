'use client'
// Resetting a member's password, shared by the Inbox and Members & roles.
// Afterwards a dialog says exactly what to give them: this semester's
// one-time password, or for a co-president a personal code shown only once.
import { useState } from 'react'
import { Copy, KeyRound } from 'lucide-react'
import { Modal } from '@/components/portal/Modal'
import { useConfirm, useMutation, useToast } from '@/components/portal/feedback'
import { resetMemberPassword } from './actions'

type Done = { name: string; personalCode: string | null; codeOn: boolean }

export function useResetPassword() {
  const { run, pending } = useMutation()
  const confirm = useConfirm()
  const toast = useToast()
  const [done, setDone] = useState<Done | null>(null)

  async function reset(member: { id: string; name: string }, opts: { isAdmin: boolean; ask: boolean }) {
    if (opts.ask && !(await confirm({
      title: `Reset ${member.name}'s password?`,
      body: opts.isAdmin
        ? 'You’ll get a personal one-time code to give them. Co-presidents can’t use the shared one-time password.'
        : 'They sign in with this semester’s one-time password, then choose a new password. Their current password keeps working until they do.',
      confirmLabel: 'Reset password',
    }))) return
    const res = await run(async () => { const r = await resetMemberPassword(member.id); if (!r.ok) throw new Error(r.error); return r })
    if (res) setDone({ name: res.name, personalCode: res.personalCode, codeOn: res.codeOn })
  }

  const first = done?.name.split(' ')[0] ?? ''
  const dialog = (
    <Modal
      open={done !== null}
      onClose={() => setDone(null)}
      title={`${done?.name ?? ''}'s password is reset`}
      footer={<button type="button" className="ui-btn ui-btn-primary" onClick={() => setDone(null)}>Done</button>}
    >
      {done?.personalCode ? (
        <div className="ui-stack" style={{ gap: 12 }}>
          <p className="ui-small" style={{ lineHeight: 1.6 }}>Give {first} this one-time code, in person or by text. It works once, for the next 24 hours, and it won&apos;t be shown again.</p>
          <div className="reset-code">
            <KeyRound size={18} />
            <strong>{done.personalCode}</strong>
            <button type="button" className="ui-btn ui-btn-ghost ui-btn-sm" onClick={() => { navigator.clipboard?.writeText(done.personalCode!); toast.success('Copied') }}>
              <Copy size={14} /> Copy
            </button>
          </div>
          <p className="ui-small ui-muted" style={{ lineHeight: 1.6 }}>They go to Member Login, enter their email and this code as the password, then choose a new password.</p>
        </div>
      ) : (
        <p className="ui-small" style={{ lineHeight: 1.6 }}>
          {done?.codeOn
            ? <>Give {first} this semester&apos;s one-time password (the one you set in Settings). They go to Member Login, enter their email and the one-time password, then choose a new password.</>
            : <>No one-time password is set right now. Set one in Control Panel → Settings, then give it to {first}. They sign in with it and choose a new password.</>}
        </p>
      )}
    </Modal>
  )
  return { reset, pending, dialog }
}
