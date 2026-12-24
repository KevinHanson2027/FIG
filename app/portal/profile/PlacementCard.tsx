'use client'
// A member's own line on the public Placements page: their latest internship
// or job. Everything else on the card comes from their profile.
import { useState } from 'react'
import { ExternalLink, Trash2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { isKnownCompany, websiteUrl } from '@/lib/companies'
import type { Placement } from '@/lib/types'
import { must, useConfirm, useMutation } from '@/components/portal/feedback'
import { Notice } from '@/components/portal/ui'

export default function PlacementCard({ member, placement }: {
  member: { id: string; name: string; class_year: number | null }
  placement: Placement | null
}) {
  const [role, setRole] = useState(placement?.role ?? '')
  const [company, setCompany] = useState(placement?.company ?? '')
  const [website, setWebsite] = useState(placement?.company_url ?? '')
  const { run, pending } = useMutation()
  const confirm = useConfirm()
  const classYear = member.class_year ?? placement?.class_year
  // Only asked for companies whose website and logo we don't have.
  const askWebsite = Boolean(company.trim()) && !isKnownCompany(company)
  const url = askWebsite ? websiteUrl(website) : null
  const badWebsite = askWebsite && Boolean(website.trim()) && !url
  const dirty = role.trim() !== (placement?.role ?? '') || company.trim() !== (placement?.company ?? '') || url !== (placement?.company_url ?? null)

  async function save(e: React.FormEvent) {
    e.preventDefault()
    const row = { role: role.trim(), company: company.trim(), ...(url !== (placement?.company_url ?? null) && { company_url: url }) }
    await run(async () => {
      const supabase = createClient()
      must(placement
        ? await supabase.from('placements').update(row).eq('id', placement.id)
        : await supabase.from('placements').insert({ ...row, member_id: member.id, name: member.name, class_year: member.class_year }))
    }, { success: 'Saved. It’s on the Placements page.' })
  }

  async function remove() {
    if (!placement || !(await confirm({ title: 'Remove your placement?', body: 'It comes off the public Placements page.', confirmLabel: 'Remove', danger: true }))) return
    const ok = await run(async () => { must(await createClient().from('placements').delete().eq('id', placement.id)); return true }, { success: 'Removed' })
    if (ok) { setRole(''); setCompany(''); setWebsite('') }
  }

  return (
    <section className="ui-card">
      <div className="ui-card-head">
        <div style={{ flex: 1, minWidth: 0 }}>
          <h2>Internship or job</h2>
          <p>Your latest role, for the public Placements page{classYear ? ` (Class of ${classYear})` : ''}.</p>
        </div>
        <a href="/placements" target="_blank" rel="noopener noreferrer" className="ui-btn ui-btn-ghost ui-btn-sm">View page <ExternalLink size={15} /></a>
      </div>
      <div className="ui-card-body">
        {!classYear ? (
          <Notice tone="info">Choose your graduation year above and publish it first, so we know which class to list you under.</Notice>
        ) : (
          <form onSubmit={save} className="ui-form">
            <div className="ui-form-grid">
              <div className="ui-field">
                <label htmlFor="pp-role">Role</label>
                <input id="pp-role" className="ui-input" maxLength={160} placeholder="Wealth Management Intern" value={role} onChange={e => setRole(e.target.value)} />
              </div>
              <div className="ui-field">
                <label htmlFor="pp-company">Company</label>
                <input id="pp-company" className="ui-input" maxLength={160} placeholder="UBS" value={company} onChange={e => setCompany(e.target.value)} />
              </div>
              {askWebsite && (
                <div className="ui-field span-2">
                  <label htmlFor="pp-website">Company website <span className="ui-muted">(optional)</span></label>
                  <input id="pp-website" className="ui-input" inputMode="url" maxLength={300} placeholder="https://www.company.com" value={website} onChange={e => setWebsite(e.target.value)} />
                  {badWebsite
                    ? <span className="ui-hint ui-down">That isn&apos;t a website address.</span>
                    : <span className="ui-hint">Adds the company&apos;s logo and a link to your card.</span>}
                </div>
              )}
            </div>
            <div className="ui-row">
              <button type="submit" className="ui-btn ui-btn-primary" disabled={pending || !dirty || badWebsite || !role.trim() || !company.trim()}>
                {placement ? 'Save changes' : 'Add to Placements'}
              </button>
              {placement && (
                <button type="button" className="ui-btn ui-btn-ghost" onClick={remove} disabled={pending}><Trash2 size={15} /> Remove</button>
              )}
            </div>
          </form>
        )}
      </div>
    </section>
  )
}
