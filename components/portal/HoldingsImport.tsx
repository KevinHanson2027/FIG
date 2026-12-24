'use client'
import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowRight, FileSpreadsheet, Upload } from 'lucide-react'
import { applyHoldingsImport, previewHoldingsImport } from '@/app/portal/portfolio/actions'
import type { ClosedPlan, DatesPlan, ImportChoices, ImportPlan, PlanUpdate, PositionsPlan, ReturnsPlan, ValuesPlan } from '@/lib/fidelity'
import { day, money, num, todayET } from '@/lib/format'
import { PORTFOLIO_LEVEL } from '@/lib/portfolio'
import { Modal } from './Modal'
import { useToast } from './feedback'
import { Signed } from './SnapshotCard'
import { StockLogo } from './StockLogo'
import { Notice } from './ui'

type AddChoices = NonNullable<ImportChoices['added']>
type SaleChoices = NonNullable<ImportChoices['sales']>
type LoadedFile = { name: string; text: string }

const MAX_BYTES = 900_000

/** "Update from Fidelity": drop a Fidelity CSV, review what changes, apply. */
export function HoldingsImport({ sectors, lastUpload, onClose }: {
  sectors: string[]
  /** When the last positions file was uploaded and by whom, as text. */
  lastUpload: string | null
  onClose: () => void
}) {
  const router = useRouter()
  const toast = useToast()
  const [file, setFile] = useState<LoadedFile | null>(null)
  const [plan, setPlan] = useState<ImportPlan | null>(null)
  const [busy, setBusy] = useState<'' | 'reading' | 'saving'>('')
  const [error, setError] = useState('')
  const [over, setOver] = useState(false)
  const [added, setAdded] = useState<AddChoices>({})
  const [sell, setSell] = useState<Set<string>>(new Set())
  const [dates, setDates] = useState<Set<string>>(new Set())
  const [sales, setSales] = useState<SaleChoices>({})
  /** Files chosen together are gone through one after the other. */
  const [waiting, setWaiting] = useState<File[]>([])

  async function preview(f: LoadedFile, account?: number) {
    setBusy('reading')
    setError('')
    try {
      const res = await previewHoldingsImport({ text: f.text, filename: f.name, account })
      if (!res.ok) { setError(res.error); return }
      setFile(f)
      setPlan(res.plan)
      if (res.plan.kind === 'positions') {
        setAdded(Object.fromEntries(res.plan.added.map(a => [a.key, { sector: a.sector, purchased_on: a.purchased_on, matchId: a.suggest }])))
        setSell(new Set(res.plan.sellByDefault ? res.plan.missing.map(m => m.id) : []))
      } else if (res.plan.kind === 'closed') {
        setSales(Object.fromEntries(res.plan.added.map(a => [a.key, { sold_on: null, acquired_on: a.acquired_on, shares: a.shares }])))
      } else if (res.plan.kind === 'dates') {
        setDates(new Set(res.plan.items.filter(i => i.ok).map(i => i.id)))
      }
    } catch {
      setError('Couldn’t read that file. Check your connection and try again.')
    } finally {
      setBusy('')
    }
  }

  async function choose(files: File[]) {
    // Positions first: purchase dates are checked against the share counts in it.
    const [f, ...rest] = [...files].sort((a, b) => Number(/position/i.test(b.name)) - Number(/position/i.test(a.name)))
    if (!f) return
    setWaiting(rest)
    if (f.size > MAX_BYTES) { setError(`${f.name} is too large to be a Fidelity export.`); return }
    await preview({ name: f.name, text: await f.text() })
  }

  async function apply() {
    if (!file || !plan) return
    setBusy('saving')
    setError('')
    try {
      const choices: ImportChoices = plan.kind === 'positions'
        ? { account: plan.account, added, sell: [...sell] }
        : plan.kind === 'closed' ? { account: plan.account, sales }
        : { dates: [...dates] }
      const res = await applyHoldingsImport({ text: file.text, filename: file.name, account: 'account' in plan ? plan.account : undefined, choices })
      if (!res.ok) { setError(res.error); return }
      toast.success(res.message)
      router.refresh()
      if (waiting.length) await next()
      else onClose()
    } catch {
      setError('Couldn’t save. Check your connection and try again.')
    } finally {
      setBusy('')
    }
  }

  function reset() {
    setFile(null)
    setPlan(null)
    setError('')
  }

  async function next() {
    reset()
    await choose(waiting)
  }

  const changes = plan?.kind === 'positions'
    ? plan.updates.length + plan.added.length + [...sell].filter(id => !Object.values(added).some(a => a.matchId === id)).length + (plan.cash.before !== plan.cash.after ? 1 : 0)
    : plan?.kind === 'closed' ? (plan.partial ? 0 : plan.added.filter(a => sales[a.key]?.sold_on).length)
    : plan?.kind === 'dates' ? dates.size : plan?.kind === 'returns' ? plan.list.length : plan?.days ?? 0
  const nothing = plan !== null && plan.kind !== 'positions' && changes === 0

  return (
    <Modal
      open
      onClose={onClose}
      wide
      title="Update from Fidelity"
      description={plan ? <><FileSpreadsheet size={13} style={{ verticalAlign: -2 }} /> {file?.name}{waiting.length > 0 && ` · ${waiting.length} more after this`}</> : 'Bring in shares, cost, cash, purchases and sales from Fidelity downloads.'}
      footer={plan ? (
        <>
          <button type="button" className="ui-btn ui-btn-ghost" onClick={() => { reset(); setWaiting([]) }} style={{ marginRight: 'auto' }} disabled={busy !== ''}>Use another file</button>
          <button type="button" className="ui-btn ui-btn-secondary" onClick={onClose}>Cancel</button>
          {/* A positions file with no changes still records that holdings were checked against Fidelity. */}
          <button type="button" className="ui-btn ui-btn-primary" onClick={nothing && waiting.length > 0 ? next : apply} disabled={busy !== '' || (nothing && waiting.length === 0)}>
            {busy === 'saving' ? 'Saving…' : waiting.length > 0 ? (nothing ? 'Open the next file' : 'Apply and open the next file') : plan.kind === 'closed' && plan.added.length > 0 && !plan.partial ? (changes > 0 ? `Add ${changes} sale${changes === 1 ? '' : 's'}` : 'Enter a sold date') : changes > 0 ? 'Apply update' : plan.kind === 'positions' ? 'Mark as up to date' : 'Nothing to change'}
          </button>
        </>
      ) : undefined}
    >
      {error && <div style={{ marginBottom: 16 }}><Notice tone="error">{error}</Notice></div>}

      {!plan ? (
        <>
          <label
            className={`import-drop${over ? ' over' : ''}`}
            onDragOver={e => { e.preventDefault(); setOver(true) }}
            onDragLeave={() => setOver(false)}
            onDrop={e => { e.preventDefault(); setOver(false); choose([...e.dataTransfer.files]) }}
          >
            <Upload size={22} aria-hidden />
            <strong>{busy === 'reading' ? 'Reading…' : 'Choose Fidelity CSVs'}</strong>
            <span>or drop them here, one or several</span>
            <input type="file" accept=".csv,text/csv" multiple className="ui-sr-only" disabled={busy !== ''}
              onChange={e => { choose([...(e.target.files ?? [])]); e.target.value = '' }} />
          </label>
          <p className="ui-hint" style={{ marginTop: 12 }}>{lastUpload ? `Last positions upload: ${lastUpload}.` : 'No positions file has been uploaded yet.'}</p>
          <ol className="import-steps">
            <li><strong>Shares, cost, bonds and cash:</strong> on Fidelity.com open <em>Accounts → Positions</em> and use the download icon. Do this after every trade.</li>
            <li><strong>Each purchase, with its date and price:</strong> open <em>Activity &amp; Orders → History</em>, choose the longest date range, and download. Do this after buying or selling. A spreadsheet with <em>Symbol</em>, <em>Date</em>, <em>Shares</em> and <em>Cost</em> columns, saved as CSV, works too.</li>
            <li><strong>What FIG sold:</strong> under <em>Accounts → Positions</em>, change the view to <em>Closed positions</em>, set the timeframe to <em>Custom</em> from 01/01/2013 to today, click Apply, and use the download icon.</li>
            <li><strong>The fund&apos;s returns:</strong> on Fidelity&apos;s performance page, download <em>Historical returns</em> and <em>Periodic returns</em> (cumulative). Do this once a month so the performance chart matches Fidelity.</li>
          </ol>
          <p className="ui-hint" style={{ marginTop: 12 }}>You review every change before anything is saved. Account numbers are never stored.</p>
        </>
      ) : plan.kind === 'positions' ? (
        <PositionsPreview plan={plan} sectors={sectors} added={added} setAdded={setAdded} sell={sell} setSell={setSell}
          onAccount={i => file && preview(file, i)} busy={busy !== ''} last={waiting.length === 0} />
      ) : plan.kind === 'closed' ? (
        <ClosedPreview plan={plan} sales={sales} setSales={setSales} onAccount={i => file && preview(file, i)} busy={busy !== ''} />
      ) : plan.kind === 'dates' ? (
        <DatesPreview plan={plan} dates={dates} setDates={setDates} />
      ) : (
        plan.kind === 'returns' ? <ReturnsPreview plan={plan} /> : <ValuesPreview plan={plan} />
      )}
    </Modal>
  )
}

/** The fund's value on past days, for the performance chart. */
function ReturnsPreview({ plan }: { plan: ReturnsPlan }) {
  const month = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', year: 'numeric' })
  return (
    <div>
      <div className="import-summary">
        <span><strong>Fidelity’s returns</strong> through {day(plan.through)}</span>
        {plan.since && <span>{plan.months} months, from {month(plan.since)}</span>}
      </div>
      <dl className="ui-dl">
        {plan.list.map(r => [<dt key={r.label}>{plan.since ? month(r.label) : r.label === 'All' ? 'Since the start' : r.label}</dt>, <dd key={`${r.label}-v`}><Signed v={r.value} /></dd>])}
      </dl>
      <p className="ui-small" style={{ lineHeight: 1.6, marginTop: 12 }}>The performance chart will follow these. No holdings change.</p>
    </div>
  )
}

function ValuesPreview({ plan }: { plan: ValuesPlan }) {
  return (
    <div>
      <div className="import-summary">
        <span><strong>Fund values</strong> for {plan.days.toLocaleString('en-US')} days</span>
        <span>{day(plan.first.date)} – {day(plan.last.date)}</span>
      </div>
      <p className="ui-small" style={{ lineHeight: 1.6 }}>
        {money(plan.first.value, true)} on {day(plan.first.date)}, {money(plan.last.value, true)} on {day(plan.last.date)}. These fill in the performance chart and don’t change any holdings.
        {plan.replaced > 0 && ` ${plan.replaced.toLocaleString('en-US')} of these days already have a value, which the file replaces.`}
      </p>
    </div>
  )
}

function AccountPicker({ plan, onAccount, busy }: { plan: Pick<PositionsPlan, 'accounts' | 'account'>; onAccount: (i: number) => void; busy: boolean }) {
  if (plan.accounts.length < 2) return <span>{plan.accounts[0]}</span>
  return (
    <label className="ui-row" style={{ gap: 6 }}>
      <span>Account</span>
      <select className="ui-select" style={{ height: 30, width: 'auto' }} value={plan.account} disabled={busy} onChange={e => onAccount(Number(e.target.value))}>
        {plan.accounts.map((a, i) => <option key={a} value={i}>{a}</option>)}
      </select>
    </label>
  )
}

/* ---------- Positions ---------- */

function arrow(from: string, to: string, changed: boolean) {
  if (!changed) return <span>{to}</span>
  return <span className="nowrap"><span className="ui-muted">{from}</span><ArrowRight size={12} className="import-arrow" aria-label="becomes" />{to}</span>
}

function UpdateRow({ u }: { u: PlanUpdate }) {
  const bond = u.after.asset_type === 'bond' && !u.after.ticker
  const has = (k: keyof PlanUpdate['after']) => u.changed.includes(k)
  const qty = (v: number) => (bond ? money(v) : num(v, 4))
  const cost = (v: number | null) => (v === null ? '—' : bond ? num(v, 3) : money(v, true))
  return (
    <tr>
      <td><strong style={{ color: 'var(--ui-ink)' }}>{u.label}</strong>{has('cusip') && <span className="cell-sub">CUSIP {u.after.cusip}</span>}</td>
      <td className="num">{arrow(qty(u.before.shares), qty(u.after.shares), has('shares'))}</td>
      <td className="num">{arrow(cost(u.before.cost_basis), cost(u.after.cost_basis), has('cost_basis'))}</td>
      <td className="num">{bond ? arrow(money(u.before.manual_value, true), money(u.after.manual_value, true), has('manual_value')) : <span className="ui-muted">live</span>}</td>
    </tr>
  )
}

export function PositionsPreview({ plan, sectors, added, setAdded, sell, setSell, onAccount, busy, last = true }: {
  plan: PositionsPlan
  sectors: string[]
  added: AddChoices
  setAdded: React.Dispatch<React.SetStateAction<AddChoices>>
  sell: Set<string>
  setSell: React.Dispatch<React.SetStateAction<Set<string>>>
  onAccount: (i: number) => void
  busy: boolean
  /** No other file follows this one. */
  last?: boolean
}) {
  const matched = useMemo(() => new Set(Object.values(added).map(a => a.matchId).filter(Boolean) as string[]), [added])
  const missing = plan.missing.filter(m => !matched.has(m.id))
  const setChoice = (key: string, patch: Partial<AddChoices[string]>) => setAdded(a => ({ ...a, [key]: { ...a[key], ...patch } }))
  const toggleSell = (id: string) => setSell(s => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const soldOn = plan.asOf.date ? day(plan.asOf.date) : 'today'

  return (
    <div>
      <div className="import-summary">
        <span><strong>Positions</strong>{plan.asOf.label ? ` as of ${plan.asOf.label}` : ''}</span>
        <AccountPicker plan={plan} onAccount={onAccount} busy={busy} />
        <span>{money(plan.fileValue, true)} in the account</span>
      </div>
      {last && (plan.added.length > 0 || plan.updates.some(u => u.changed.includes('shares'))) && (
        <p className="ui-hint" style={{ marginBottom: 16 }}>FIG bought or sold since the last upload. Add the History file next, so each purchase is listed with its date and price.</p>
      )}

      <section className="import-section">
        <h3>Cash</h3>
        <p style={{ marginBottom: 0 }}>
          {plan.cash.before === plan.cash.after
            ? <>Stays at {money(plan.cash.after, true)}.</>
            : <>{money(plan.cash.before, true)} <ArrowRight size={12} className="import-arrow" aria-label="becomes" /> <strong style={{ color: 'var(--ui-ink)' }}>{money(plan.cash.after, true)}</strong></>}
          {plan.cash.sources.length > 0 && <> ({plan.cash.sources.join(' + ')})</>}
        </p>
      </section>

      <section className="import-section">
        <h3>{plan.updates.length ? `${plan.updates.length} holding${plan.updates.length === 1 ? '' : 's'} updated` : 'No changes to current holdings'}</h3>
        <p>{plan.unchanged > 0 ? `${plan.unchanged} already match Fidelity. ` : ''}Values for stocks and ETFs stay live; bonds take Fidelity&apos;s price.</p>
        {plan.updates.length > 0 && (
          <div className="import-scroll">
            <table className="ui-table">
              <thead><tr><th>Holding</th><th className="num">Shares</th><th className="num">Avg cost</th><th className="num">Value</th></tr></thead>
              <tbody>{plan.updates.map(u => <UpdateRow key={u.id} u={u} />)}</tbody>
            </table>
          </div>
        )}
      </section>

      {plan.added.length > 0 && (
        <section className="import-section">
          <h3>
            {[
              plan.added.length - matched.size > 0 ? `${plan.added.length - matched.size} new in Fidelity` : '',
              matched.size > 0 ? `${matched.size} linked to holdings already listed` : '',
            ].filter(Boolean).join(', ')}
          </h3>
          <p>
            Pick a sector for each new one. Holdings the portal lists without a ticker or CUSIP (like bonds entered by hand)
            are linked by name, so check that each <em>Same as</em> is right.
          </p>
          <div className="import-new">
            {plan.added.map(a => {
              const c = added[a.key] ?? { sector: a.sector, purchased_on: a.purchased_on, matchId: a.suggest }
              const bond = a.fields.asset_type === 'bond'
              return (
                <div key={a.key} className="import-new-row">
                  <div style={{ minWidth: 0 }}>
                    <strong style={{ color: 'var(--ui-ink)' }}>{a.fields.ticker ?? a.name}</strong>
                    <span className="cell-sub" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.fields.ticker ? a.name : `CUSIP ${a.fields.cusip}`}</span>
                    <span className="cell-sub">{bond ? `${money(a.fields.shares)} face` : `${num(a.fields.shares, 4)} shares`} · {money(a.value, true)}</span>
                  </div>
                  {plan.missing.length > 0 && (
                    <div className="ui-field">
                      <label htmlFor={`m-${a.key}`}>Portal holding</label>
                      <select id={`m-${a.key}`} className="ui-select" value={c.matchId ?? ''} onChange={e => setChoice(a.key, { matchId: e.target.value || null })}>
                        <option value="">Add as new</option>
                        {plan.missing.map(m => (
                          <option key={m.id} value={m.id} disabled={matched.has(m.id) && c.matchId !== m.id}>Same as {m.label}</option>
                        ))}
                      </select>
                    </div>
                  )}
                  {!c.matchId && (
                    <div className="ui-field">
                      <label htmlFor={`s-${a.key}`}>Sector</label>
                      <select id={`s-${a.key}`} className="ui-select" value={c.sector ?? ''} onChange={e => setChoice(a.key, { sector: e.target.value || null })}>
                        <option value="">{PORTFOLIO_LEVEL}</option>
                        {sectors.map(s => <option key={s}>{s}</option>)}
                      </select>
                    </div>
                  )}
                  <div className="ui-field">
                    <label htmlFor={`d-${a.key}`}>First bought <span className="ui-muted">(optional)</span></label>
                    <input id={`d-${a.key}`} className="ui-input" type="date" value={c.purchased_on ?? ''} max={new Date().toISOString().slice(0, 10)}
                      onChange={e => setChoice(a.key, { purchased_on: e.target.value || null })} />
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      )}

      {missing.length > 0 && (
        <section className="import-section">
          <h3>{missing.length} not in this file</h3>
          <p>
            {plan.sellByDefault
              ? `Checked holdings are marked as sold on ${soldOn} and move to Closed positions. Uncheck anything FIG still owns.`
              : 'Most current holdings are missing from this file. Check that it’s the right account before marking anything as sold.'}
          </p>
          <ul className="ui-list" style={{ border: '1px solid var(--ui-line)', borderRadius: 'var(--ui-radius)' }}>
            {missing.map(m => (
              <li key={m.id} className="ui-list-item" style={{ padding: '8px 12px' }}>
                <label className="ui-check" style={{ flex: 1, alignItems: 'center' }}>
                  <input type="checkbox" checked={sell.has(m.id)} onChange={() => toggleSell(m.id)} style={{ marginTop: 0 }} />
                  <span><strong style={{ color: 'var(--ui-ink)' }}>{m.label}</strong> <span className="ui-muted">· {m.sector ?? PORTFOLIO_LEVEL}</span></span>
                </label>
                <span className="ui-small ui-muted">{sell.has(m.id) ? 'Mark as sold' : 'Keep'}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {plan.skipped.length > 0 && (
        <section className="import-section">
          <h3>Skipped</h3>
          <ul className="ui-small ui-muted" style={{ paddingLeft: 18, lineHeight: 1.6 }}>
            {plan.skipped.map((s, i) => <li key={i}><strong>{s.symbol}</strong>: {s.reason}</li>)}
          </ul>
        </section>
      )}
    </div>
  )
}

/* ---------- Closed positions ---------- */

export function ClosedPreview({ plan, sales, setSales, onAccount, busy }: {
  plan: ClosedPlan
  sales: SaleChoices
  setSales: React.Dispatch<React.SetStateAction<SaleChoices>>
  onAccount: (i: number) => void
  busy: boolean
}) {
  const today = todayET()
  const setChoice = (key: string, patch: Partial<SaleChoices[string]>) => setSales(s => ({ ...s, [key]: { ...s[key], ...patch } }))
  const some = `${plan.different.slice(0, 6).join(', ')}${plan.different.length > 6 ? ` and ${plan.different.length - 6} more` : ''}`

  return (
    <div>
      <div className="import-summary">
        <span><strong>Closed positions</strong>{plan.asOf.label ? ` as of ${plan.asOf.label}` : ''}</span>
        <AccountPicker plan={plan} onAccount={onAccount} busy={busy} />
        {plan.unchanged > 0 && <span>{plan.unchanged} already match</span>}
      </div>
      {plan.partial ? (
        <Notice tone="warn">
          <strong>This file doesn&apos;t go back far enough.</strong> It leaves out sales the portal already has ({some}), so new ones can&apos;t be told apart.
          On Fidelity, set the timeframe to Custom from 01/01/2013 to today and download it again.
        </Notice>
      ) : (
        <>
          {plan.added.length === 0 ? (
            <p className="ui-small ui-muted" style={{ lineHeight: 1.6 }}>No new sales in this file.</p>
          ) : (
            <section className="import-section">
              <h3>{plan.added.length} new sale{plan.added.length === 1 ? '' : 's'}</h3>
              <p>Fidelity&apos;s file has no dates. Open each stock on the Closed positions page to see when it was sold. One without a sold date is left out for now.</p>
              <div className="import-new">
                {plan.added.map(a => {
                  const c = sales[a.key] ?? { sold_on: null, acquired_on: a.acquired_on, shares: a.shares }
                  const gain = a.proceeds - (a.cost ?? 0)
                  return (
                    <div key={a.key} className="import-sale">
                      <div className="stock-cell">
                        <StockLogo symbol={a.symbol} name={a.name} type={a.asset_type} />
                        <div style={{ minWidth: 0 }}>
                          <strong style={{ color: 'var(--ui-ink)' }}>{a.symbol}</strong>
                          <span className="cell-sub">{a.name}</span>
                        </div>
                        <div className="import-sale-amounts">
                          {a.cost === null ? 'No cost' : money(a.cost, true)}<ArrowRight size={12} className="import-arrow" aria-label="sold for" />{money(a.proceeds, true)}
                          <span className="cell-sub"><span className={gain >= 0 ? 'ui-up' : 'ui-down'}>{gain >= 0 ? '+' : '−'}{money(Math.abs(gain), true)}</span></span>
                        </div>
                      </div>
                      <div className="ui-field">
                        <label htmlFor={`sold-${a.key}`}>Sold</label>
                        <input id={`sold-${a.key}`} className="ui-input" type="date" max={today} value={c.sold_on ?? ''} onChange={e => setChoice(a.key, { sold_on: e.target.value || null })} />
                      </div>
                      <div className="ui-field">
                        <label htmlFor={`bought-${a.key}`}>Bought</label>
                        <input id={`bought-${a.key}`} className="ui-input" type="date" max={c.sold_on ?? today} value={c.acquired_on ?? ''} onChange={e => setChoice(a.key, { acquired_on: e.target.value || null })} />
                      </div>
                      <div className="ui-field">
                        <label htmlFor={`shares-${a.key}`}>{a.asset_type === 'bond' ? 'Face amount' : 'Shares'} <span className="ui-muted">(optional)</span></label>
                        <input id={`shares-${a.key}`} className="ui-input" type="number" step="any" min="0" value={c.shares ?? ''} onChange={e => setChoice(a.key, { shares: e.target.value ? Number(e.target.value) : null })} />
                      </div>
                    </div>
                  )
                })}
              </div>
            </section>
          )}
          {plan.different.length > 0 && (
            <p className="ui-hint" style={{ marginTop: 12 }}>Left alone, because the portal lists more than this file does: {some}.</p>
          )}
        </>
      )}
    </div>
  )
}

/* ---------- Purchases ---------- */

const purchases = (n: number) => (n === 1 ? '1 purchase' : `${n} purchases`)

export function DatesPreview({ plan, dates, setDates }: { plan: DatesPlan; dates: Set<string>; setDates: React.Dispatch<React.SetStateAction<Set<string>>> }) {
  const toggle = (id: string) => setDates(s => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const range = plan.range.from && plan.range.to ? `${day(plan.range.from)} – ${day(plan.range.to)}` : null
  return (
    <div>
      <div className="import-summary">
        <span><strong>Purchases</strong> from {plan.source === 'history' ? 'Fidelity’s history' : 'your spreadsheet'}</span>
        {range && <span>{range}</span>}
        {plan.unchanged > 0 && <span>{plan.unchanged} already match</span>}
      </div>
      {plan.items.length === 0 ? (
        <p className="ui-small ui-muted" style={{ lineHeight: 1.6 }}>
          Nothing new about current holdings in this file.
          {plan.source === 'history' && ' Fidelity only lets you download recent years, so older purchases have to come from a spreadsheet.'}
        </p>
      ) : (
        <>
          {plan.source === 'history' && (
            <p className="ui-small ui-muted" style={{ marginBottom: 10, lineHeight: 1.55 }}>
              Purchases are checked against Fidelity&apos;s shares and cost. Anything bought before this file starts is left unchecked.
            </p>
          )}
          <div className="import-scroll" style={{ maxHeight: 380 }}>
            <table className="ui-table">
              <thead><tr><th aria-label="Use" /><th>Holding</th><th>First bought now</th><th>From the file</th><th>Check</th></tr></thead>
              <tbody>
                {plan.items.map(i => (
                  <tr key={i.id}>
                    <td style={{ width: 36 }}><input type="checkbox" aria-label={`Use ${day(i.date)} for ${i.label}`} checked={dates.has(i.id)} onChange={() => toggle(i.id)} /></td>
                    <td><strong style={{ color: 'var(--ui-ink)' }}>{i.label}</strong></td>
                    <td className="nowrap ui-muted">{i.current ? day(i.current) : '—'}{i.had > 0 && <span className="cell-sub">{purchases(i.had)}</span>}</td>
                    <td className="nowrap">{day(i.date)}{i.buys && <span className="cell-sub">{purchases(i.buys.length)}</span>}</td>
                    <td className="ui-small" style={{ color: i.ok ? 'var(--ui-green)' : 'var(--ui-amber)' }}>{i.note || 'From your sheet'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      {plan.incomplete.length > 0 && (
        <p className="ui-hint" style={{ marginTop: 10 }}>
          Not complete: {plan.incomplete.join(', ')}. This file doesn’t account for all of {plan.incomplete.length === 1 ? 'its' : 'their'} shares or cost, so the portal only lists the first purchase date.
        </p>
      )}
      {plan.unmatched > 0 && <p className="ui-hint" style={{ marginTop: 10 }}>{plan.unmatched} other symbol{plan.unmatched === 1 ? '' : 's'} in the file (sold holdings, the money market) {plan.unmatched === 1 ? 'was' : 'were'} ignored.</p>}
    </div>
  )
}
