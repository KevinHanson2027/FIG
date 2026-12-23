'use client'
// Website Content → Placements: the list on the public Placements page.
// Marketing and co-presidents add entries one by one or paste a whole list
// (e.g. a class's placements from a spreadsheet). Members can also keep their
// own entry from My Profile; entries linked to a member show "On their profile"
// (the database links a new entry to the member with the same name and class).
import { useMemo, useState } from 'react'
import { BriefcaseBusiness, ClipboardPaste, ExternalLink, Pencil, Plus, Trash2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { groupByClass, parsePlacementList } from '@/lib/placements'
import type { Placement } from '@/lib/types'
import { Modal } from '@/components/portal/Modal'
import { must, useConfirm, useMutation } from '@/components/portal/feedback'
import { Badge, EmptyState, Notice } from '@/components/portal/ui'

/** Seniors graduate in May, so from June the newest class is next year's. */
function defaultClassYear() {
  const d = new Date()
  return d.getMonth() >= 5 ? d.getFullYear() + 1 : d.getFullYear()
}

export default function PlacementsManager({ placements, ready }: { placements: Placement[]; ready: boolean }) {
  const [editing, setEditing] = useState<Placement | 'new' | null>(null)
  const [pasting, setPasting] = useState(false)
  const { run } = useMutation()
  const confirm = useConfirm()
  const byId = useMemo(() => new Map(placements.map(p => [p.id, p])), [placements])
  const classes = groupByClass(placements)

  async function remove(p: Placement) {
    if (!(await confirm({
      title: `Remove ${p.name}?`,
      body: p.member_id ? 'It disappears from the Placements page and from their My Profile. They can add it again.' : 'It disappears from the Placements page.',
      confirmLabel: 'Remove', danger: true,
    }))) return
    await run(async () => must(await createClient().from('placements').delete().eq('id', p.id)), { success: 'Removed' })
  }

  if (!ready) {
    return (
      <section className="ui-card">
        <div className="ui-card-body">
          <Notice tone="warn">
            Placements need the latest database update. Run <code className="ui-code">supabase/schema.sql</code> in Supabase (SETUP.md, step 1).
            Until then the Placements page shows the Class of 2026 list.
          </Notice>
        </div>
      </section>
    )
  }

  return (
    <section className="ui-card">
      <div className="ui-card-head" style={{ flexWrap: 'wrap' }}>
        <div>
          <h2><BriefcaseBusiness size={18} /> Placements</h2>
          <p>Shown on the public Placements page, grouped by class. Members can add their own under My Profile.</p>
        </div>
        <div className="ui-row">
          <a href="/placements" target="_blank" rel="noopener noreferrer" className="ui-btn ui-btn-ghost ui-btn-sm"><ExternalLink size={15} /> View page</a>
          <button type="button" className="ui-btn ui-btn-secondary ui-btn-sm" onClick={() => setPasting(true)}><ClipboardPaste size={15} /> Paste a list</button>
          <button type="button" className="ui-btn ui-btn-primary ui-btn-sm" onClick={() => setEditing('new')}><Plus size={15} /> Add placement</button>
        </div>
      </div>

      {classes.length === 0 ? (
        <EmptyState icon={<BriefcaseBusiness size={22} />} title="No placements yet"
          action={<button type="button" className="ui-btn ui-btn-primary" onClick={() => setPasting(true)}>Paste a list</button>}>
          Add each class&apos;s internships and jobs here.
        </EmptyState>
      ) : classes.map(cls => (
        <div key={cls.year}>
          <div className="placements-admin-class">Class of {cls.year} <span>{cls.items.length}</span></div>
          <ul className="ui-list">
            {cls.items.map(item => {
              const p = byId.get(item.id)!
              return (
                <li key={p.id} className="ui-list-item">
                  <div className="ui-list-main">
                    <div className="ui-list-title">{p.name} {p.member_id && <Badge tone="blue" title="Linked to their member profile: they can update it under My Profile">On their profile</Badge>}</div>
                    <div className="ui-list-sub">{p.role} · <strong>{p.company}</strong></div>
                  </div>
                  <button type="button" className="ui-btn ui-btn-ghost ui-btn-sm ui-btn-icon" aria-label={`Edit ${p.name}`} onClick={() => setEditing(p)}><Pencil size={15} /></button>
                  <button type="button" className="ui-btn ui-btn-ghost ui-btn-sm ui-btn-icon" aria-label={`Remove ${p.name}`} onClick={() => remove(p)}><Trash2 size={15} /></button>
                </li>
              )
            })}
          </ul>
        </div>
      ))}

      {editing && <PlacementForm placement={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      {pasting && <PasteList existing={placements} onClose={() => setPasting(false)} />}
    </section>
  )
}

function PlacementForm({ placement, onClose }: { placement: Placement | null; onClose: () => void }) {
  const [f, setF] = useState({
    name: placement?.name ?? '', year: String(placement?.class_year ?? defaultClassYear()),
    role: placement?.role ?? '', company: placement?.company ?? '',
  })
  const { run, pending } = useMutation()
  const linked = Boolean(placement?.member_id)
  const year = Number(f.year)
  const valid = f.name.trim() && f.role.trim() && f.company.trim() && year >= 1990 && year <= 2100

  async function save(e: React.FormEvent) {
    e.preventDefault()
    const row = { name: f.name.trim(), class_year: year, role: f.role.trim(), company: f.company.trim() }
    const ok = await run(async () => {
      const supabase = createClient()
      must(placement ? await supabase.from('placements').update(row).eq('id', placement.id) : await supabase.from('placements').insert(row))
      return true
    }, { success: placement ? 'Placement updated' : 'Placement added' })
    if (ok) onClose()
  }

  return (
    <Modal open onClose={onClose} title={placement ? 'Edit placement' : 'Add a placement'}
      footer={<>
        <button type="button" className="ui-btn ui-btn-secondary" onClick={onClose}>Cancel</button>
        <button type="submit" form="placement-form" className="ui-btn ui-btn-primary" disabled={pending || !valid}>{pending ? 'Saving…' : 'Save'}</button>
      </>}>
      <form id="placement-form" onSubmit={save} className="ui-form">
        <div className="ui-form-grid">
          <div className="ui-field">
            <label htmlFor="pl-name">Name</label>
            <input id="pl-name" className="ui-input" maxLength={120} required value={f.name} disabled={linked} onChange={e => setF(x => ({ ...x, name: e.target.value }))} />
          </div>
          <div className="ui-field">
            <label htmlFor="pl-year">Class of</label>
            <input id="pl-year" className="ui-input" type="number" min={1990} max={2100} required value={f.year} disabled={linked} onChange={e => setF(x => ({ ...x, year: e.target.value }))} />
          </div>
        </div>
        {linked && <span className="ui-hint">Name and class come from their profile.</span>}
        <div className="ui-field">
          <label htmlFor="pl-role">Role</label>
          <input id="pl-role" className="ui-input" maxLength={160} required placeholder="Wealth Management Intern" value={f.role} onChange={e => setF(x => ({ ...x, role: e.target.value }))} />
        </div>
        <div className="ui-field">
          <label htmlFor="pl-company">Company</label>
          <input id="pl-company" className="ui-input" maxLength={160} required placeholder="UBS" value={f.company} onChange={e => setF(x => ({ ...x, company: e.target.value }))} />
        </div>
      </form>
    </Modal>
  )
}

const personKey = (name: string, year: number) => `${name.trim().toLowerCase().replace(/\s+/g, ' ')}|${year}`

function PasteList({ existing, onClose }: { existing: Placement[]; onClose: () => void }) {
  const [year, setYear] = useState(String(defaultClassYear()))
  const [text, setText] = useState('')
  const { run, pending } = useMutation()
  // People already on the page (or listed twice in the paste) are left out,
  // so pasting a class after some members added their own makes no duplicates.
  const parsed = useMemo(() => {
    const result = parsePlacementList(text, Number(year) || null)
    const seen = new Set(existing.map(p => personKey(p.name, p.class_year)))
    const rows = result.rows.filter(r => {
      const k = personKey(r.name, r.class_year)
      if (seen.has(k)) return false
      seen.add(k)
      return true
    })
    return { rows, skipped: result.skipped, listed: result.rows.length - rows.length }
  }, [text, year, existing])

  async function save() {
    const ok = await run(async () => {
      must(await createClient().from('placements').insert(parsed.rows.map(r => ({ name: r.name, class_year: r.class_year, role: r.role, company: r.company }))))
      return true
    }, { success: `Added ${parsed.rows.length} placement${parsed.rows.length === 1 ? '' : 's'}` })
    if (ok) onClose()
  }

  return (
    <Modal open onClose={onClose} title="Paste a list of placements" wide
      footer={<>
        <button type="button" className="ui-btn ui-btn-secondary" onClick={onClose}>Cancel</button>
        <button type="button" className="ui-btn ui-btn-primary" onClick={save} disabled={pending || parsed.rows.length === 0}>
          {pending ? 'Adding…' : `Add ${parsed.rows.length || ''} placement${parsed.rows.length === 1 ? '' : 's'}`}
        </button>
      </>}>
      <div className="ui-form">
        <div className="ui-field" style={{ maxWidth: 180 }}>
          <label htmlFor="pl-paste-year">Class of</label>
          <input id="pl-paste-year" className="ui-input" type="number" min={1990} max={2100} value={year} onChange={e => setYear(e.target.value)} />
        </div>
        <div className="ui-field">
          <label htmlFor="pl-paste">One person per line</label>
          <textarea id="pl-paste" className="ui-textarea" rows={10} value={text} onChange={e => setText(e.target.value)} spellCheck={false}
            placeholder={'Sara Wentland - Debt Capital Markets Analyst, Bank of America\nMatthew Byrnes - Wealth Management Intern, UBS'} />
          <span className="ui-hint">
            Use <strong>Name - Role, Company</strong>, or paste rows from a spreadsheet with columns Name, Role, Company and, optionally, Class year.
            A line that says <strong>Class of 2027</strong> starts a new class.
          </span>
        </div>
        {text.trim() && (
          <p className="ui-small">
            <strong>{parsed.rows.length}</strong> ready to add
            {parsed.listed > 0 && <span className="ui-muted"> · {parsed.listed} already listed, left out</span>}
            {parsed.skipped.length > 0 && <span style={{ color: 'var(--ui-down)' }}> · {parsed.skipped.length} line{parsed.skipped.length === 1 ? '' : 's'} not understood: {parsed.skipped.slice(0, 3).map(s => `“${s.slice(0, 40)}”`).join(', ')}{parsed.skipped.length > 3 ? '…' : ''}</span>}
          </p>
        )}
      </div>
    </Modal>
  )
}
