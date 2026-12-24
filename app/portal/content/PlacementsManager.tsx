'use client'
// Website Content → Placements: the list on the public Placements page.
// Marketing and co-presidents add entries one by one or paste a whole list
// (e.g. a class's placements from a spreadsheet). Members can also keep their
// own entry from My Profile. An entry linked to a roster profile takes its
// name, photo, LinkedIn and FIG title from there (the database links a new
// entry to the member with the same name).
import { useMemo, useState } from 'react'
import { BriefcaseBusiness, ClipboardPaste, ExternalLink, Pencil, Plus, Trash2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { companyInfo, isKnownCompany, websiteUrl } from '@/lib/companies'
import { groupByClass, parsePlacementList, samePerson, type ListOrder } from '@/lib/placements'
import type { Member, Placement, PublicPlacement } from '@/lib/types'
import { CompanyLogo } from '@/components/CompanyLogo'
import { Avatar } from '@/components/portal/Avatar'
import { ImageUpload } from '@/components/portal/ImageUpload'
import { Modal } from '@/components/portal/Modal'
import { must, useConfirm, useMutation } from '@/components/portal/feedback'
import { EmptyState, Notice } from '@/components/portal/ui'
import { Headshot } from '@/components/public/Headshot'

export type RosterPerson = Pick<Member, 'id' | 'name' | 'title' | 'class_year' | 'status' | 'headshot_url' | 'linkedin_url'>

/** Seniors graduate in May, so from June the newest class is next year's. */
function defaultClassYear() {
  const d = new Date()
  return d.getMonth() >= 5 ? d.getFullYear() + 1 : d.getFullYear()
}

export default function PlacementsManager({ placements, cards, roster, ready }: {
  placements: Placement[]
  /** What the page shows for each entry, with its profile's details filled in. */
  cards: PublicPlacement[]
  /** Marketing sees active members here; co-presidents also see alumni. */
  roster: RosterPerson[]
  /** False until schema v9 has run. */
  ready: boolean
}) {
  const [editing, setEditing] = useState<Placement | 'new' | null>(null)
  const [pasting, setPasting] = useState(false)
  const { run } = useMutation()
  const confirm = useConfirm()
  const cardOf = useMemo(() => new Map(cards.map(c => [c.id, c])), [cards])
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
            Until then the Placements page shows names and companies without photos.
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
          <p>Shown on the public Placements page, grouped by class. Photos and LinkedIn come from each person&apos;s profile.</p>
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
          <div className="placements-admin-class">Class of {cls.year}</div>
          <ul className="ui-list">
            {cls.items.map(p => {
              const card = cardOf.get(p.id)
              const missing = [!card?.headshot_url && 'photo', !card?.linkedin_url && 'LinkedIn', !companyInfo(p.company, p.company_url).site && 'company website'].filter(Boolean)
              return (
                <li key={p.id} className="ui-list-item">
                  {card?.headshot_url
                    ? <span className="ui-avatar placements-admin-photo"><Headshot key={card.headshot_url} src={card.headshot_url} name="" sizes="36px" /></span>
                    : <Avatar name={p.name} />}
                  <div className="ui-list-main">
                    <div className="ui-list-title">{p.name}</div>
                    <div className="ui-list-sub">{p.role} · <strong>{p.company}</strong></div>
                    {missing.length > 0 && <div className="ui-list-sub placements-admin-missing">No {missing.join(', ').replace(/, ([^,]*)$/, ' or $1')} yet</div>}
                  </div>
                  <button type="button" className="ui-btn ui-btn-ghost ui-btn-sm ui-btn-icon" aria-label={`Edit ${p.name}`} onClick={() => setEditing(p)}><Pencil size={15} /></button>
                  <button type="button" className="ui-btn ui-btn-ghost ui-btn-sm ui-btn-icon" aria-label={`Remove ${p.name}`} onClick={() => remove(p)}><Trash2 size={15} /></button>
                </li>
              )
            })}
          </ul>
        </div>
      ))}

      {editing && (
        <PlacementForm
          placement={editing === 'new' ? null : editing}
          card={editing === 'new' ? undefined : cardOf.get(editing.id)}
          roster={roster.filter(m => !placements.some(p => p.member_id === m.id && p !== editing))}
          onClose={() => setEditing(null)}
        />
      )}
      {pasting && <PasteList existing={placements} onClose={() => setPasting(false)} />}
    </section>
  )
}

/** `roster` has everyone without an entry yet, plus the person being edited. */
function PlacementForm({ placement, card, roster, onClose }: {
  placement: Placement | null
  card?: PublicPlacement
  roster: RosterPerson[]
  onClose: () => void
}) {
  const [f, setF] = useState({
    member: placement?.member_id ?? '', name: placement?.name ?? '', year: String(placement?.class_year ?? defaultClassYear()),
    title: placement?.fig_title ?? '', company: placement?.company ?? '', role: placement?.role ?? '',
    website: placement?.company_url ?? '', linkedin: placement?.linkedin_url ?? '', photo: placement?.headshot_url ?? '',
  })
  const { run, pending } = useMutation()
  const set = (key: keyof typeof f) => (e: { target: { value: string } }) => setF(x => ({ ...x, [key]: e.target.value }))

  const person = roster.find(m => m.id === f.member)
  // Marketing can't open alumni profiles, but the card has what they add.
  const saved = f.member && f.member === placement?.member_id ? card : undefined
  const profilePhoto = person?.headshot_url || (!placement?.headshot_url && saved?.headshot_url)
  const profileLinkedin = person?.linkedin_url || (!placement?.linkedin_url && saved?.linkedin_url)
  const profileTitle = person?.title && (person.status === 'alumni' ? `Former ${person.title.replace(/^former /i, '')}` : person.title)

  const year = Number(f.year)
  const website = websiteUrl(f.website)
  const known = isKnownCompany(f.company)
  const company = companyInfo(f.company, f.website)
  const linkedinOk = !f.linkedin.trim() || /^https?:\/\/([a-z]{2,3}\.)?linkedin\.com\//i.test(f.linkedin.trim())
  const valid = f.name.trim() && f.role.trim() && f.company.trim() && year >= 1990 && year <= 2100 && linkedinOk && (!f.website.trim() || website)

  function pick(id: string) {
    const m = roster.find(x => x.id === id)
    setF(x => ({ ...x, member: id, name: m?.name ?? x.name, year: m?.class_year ? String(m.class_year) : x.year }))
  }

  async function save(e: React.FormEvent) {
    e.preventDefault()
    const row = {
      member_id: f.member || null, name: f.name.trim(), class_year: year, fig_title: f.title.trim() || null,
      company: f.company.trim(), role: f.role.trim(), company_url: website,
      linkedin_url: f.linkedin.trim() || null, headshot_url: f.photo || null,
    }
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
          <div className="ui-field span-2">
            <label htmlFor="pl-member">Roster profile</label>
            <select id="pl-member" className="ui-select" value={f.member} onChange={e => pick(e.target.value)}>
              <option value="">Not on the roster</option>
              {f.member && !person && <option value={f.member}>{f.name}</option>}
              {roster.map(m => <option key={m.id} value={m.id}>{m.name}{m.status === 'alumni' ? ' (alumni)' : ''}</option>)}
            </select>
            <span className="ui-hint">Their name, photo, LinkedIn and FIG title come from their profile.</span>
          </div>
          {!f.member && (
            <div className="ui-field">
              <label htmlFor="pl-name">Name</label>
              <input id="pl-name" className="ui-input" maxLength={120} required value={f.name} onChange={set('name')} />
            </div>
          )}
          <div className="ui-field">
            <label htmlFor="pl-year">Class of</label>
            <input id="pl-year" className="ui-input" type="number" min={1990} max={2100} required value={f.year} disabled={Boolean(person?.class_year)} onChange={set('year')} />
          </div>
          <div className={f.member ? 'ui-field' : 'ui-field span-2'}>
            <label htmlFor="pl-title">FIG title</label>
            <input id="pl-title" className="ui-input" maxLength={120} placeholder={profileTitle || 'Former Healthcare Analyst'} value={f.title} onChange={set('title')} />
            {f.member && <span className="ui-hint">Blank uses their profile&apos;s title, with “Former” once they graduate.</span>}
          </div>
          <div className="ui-field">
            <label htmlFor="pl-company">Company</label>
            <input id="pl-company" className="ui-input" maxLength={160} required placeholder="Mastercard" value={f.company} onChange={set('company')} />
          </div>
          <div className="ui-field">
            <label htmlFor="pl-role">Role</label>
            <input id="pl-role" className="ui-input" maxLength={160} required placeholder="Product Management" value={f.role} onChange={set('role')} />
          </div>
          <div className="ui-field span-2">
            <label htmlFor="pl-website">Company website</label>
            <div className="placements-admin-site">
              <CompanyLogo src={company.logo} name={f.company} />
              <input id="pl-website" className="ui-input" inputMode="url" maxLength={300} placeholder={(known && companyInfo(f.company).site) || 'https://www.company.com'} value={f.website} onChange={set('website')} />
            </div>
            {f.website.trim() && !website
              ? <span className="ui-hint ui-down">That isn&apos;t a website address.</span>
              : <span className="ui-hint">{known ? 'We already have this company’s website and logo.' : 'Adds the link and the logo to their card.'}</span>}
          </div>
          {(!profileLinkedin || f.linkedin) && (
            <div className="ui-field span-2">
              <label htmlFor="pl-linkedin">LinkedIn</label>
              <input id="pl-linkedin" className="ui-input" inputMode="url" maxLength={300} placeholder="https://www.linkedin.com/in/their-name" value={f.linkedin} onChange={set('linkedin')} />
              {!linkedinOk && <span className="ui-hint ui-down">LinkedIn links start with https://www.linkedin.com/</span>}
            </div>
          )}
          {(!profilePhoto || f.photo) && (
            <div className="ui-field span-2">
              <label>Photo</label>
              <ImageUpload value={f.photo} onChange={photo => setF(x => ({ ...x, photo }))} bucket="images" pathPrefix="placements/" maxSize={1000} label="Upload photo" />
            </div>
          )}
        </div>
      </form>
    </Modal>
  )
}

function PasteList({ existing, onClose }: { existing: Placement[]; onClose: () => void }) {
  const [year, setYear] = useState(String(defaultClassYear()))
  const [text, setText] = useState('')
  const [order, setOrder] = useState<ListOrder>('company-first')
  const { run, pending } = useMutation()
  // People already on the page (or listed twice in the paste) are left out,
  // so a running list can be pasted again whenever it grows.
  const parsed = useMemo(() => {
    const result = parsePlacementList(text, Number(year) || null, order)
    const rows: typeof result.rows = []
    for (const r of result.rows) if (![...existing, ...rows].some(p => samePerson(p, r))) rows.push(r)
    return { rows, skipped: result.skipped, listed: result.rows.length - rows.length }
  }, [text, year, order, existing])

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
        <div className="ui-form-grid">
          <div className="ui-field">
            <label htmlFor="pl-paste-year">Class of</label>
            <input id="pl-paste-year" className="ui-input" type="number" min={1990} max={2100} value={year} onChange={e => setYear(e.target.value)} />
          </div>
          <div className="ui-field">
            <label htmlFor="pl-paste-order">After each name</label>
            <select id="pl-paste-order" className="ui-select" value={order} onChange={e => setOrder(e.target.value as ListOrder)}>
              <option value="company-first">Company, then role</option>
              <option value="role-first">Role, then company</option>
            </select>
          </div>
        </div>
        <div className="ui-field">
          <label htmlFor="pl-paste">One person per line</label>
          <textarea id="pl-paste" className="ui-textarea" rows={10} value={text} onChange={e => setText(e.target.value)} spellCheck={false}
            placeholder={order === 'company-first'
              ? '1. Kevin Hanson - Mastercard, Product Management\n2. Spencer Lund - VanEck, Quantitative Analyst Intern'
              : 'Kevin Hanson - Product Management, Mastercard\nSpencer Lund - Quantitative Analyst Intern, VanEck'} />
          <span className="ui-hint">
            Rows from a spreadsheet work too. A line that says <strong>Class of 2028</strong> starts a new class.
            People are matched to their roster profile by name, and anyone already on the page is left out.
          </span>
        </div>
        {parsed.rows.length > 0 && (
          <div className="ui-table-wrap placements-admin-preview">
            <table className="ui-table">
              <thead><tr><th>Name</th><th>Company</th><th>Role</th><th>Class</th></tr></thead>
              <tbody>
                {parsed.rows.map((r, i) => <tr key={i}><td>{r.name}</td><td>{r.company}</td><td>{r.role}</td><td>{r.class_year}</td></tr>)}
              </tbody>
            </table>
          </div>
        )}
        {text.trim() && (
          <p className="ui-small">
            <strong>{parsed.rows.length}</strong> ready to add
            {parsed.listed > 0 && <span className="ui-muted"> · {parsed.listed} already on the page, left out</span>}
            {parsed.skipped.length > 0 && <span style={{ color: 'var(--ui-down)' }}> · {parsed.skipped.length} line{parsed.skipped.length === 1 ? '' : 's'} not understood: {parsed.skipped.slice(0, 3).map(s => `“${s.slice(0, 40)}”`).join(', ')}{parsed.skipped.length > 3 ? '…' : ''}</span>}
          </p>
        )}
      </div>
    </Modal>
  )
}
