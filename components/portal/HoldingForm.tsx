'use client'
// Add or edit one holding. Opened from the holdings table and the Sector Workspace.
import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import type { AssetType, Holding } from '@/lib/types'
import { PORTFOLIO_LEVEL } from '@/lib/portfolio'
import { money, todayET } from '@/lib/format'
import { Modal } from './Modal'
import { must, useConfirm, useMutation } from './feedback'

export const ASSET_TYPES: { value: AssetType; label: string }[] = [
  { value: 'equity', label: 'Stock' }, { value: 'etf', label: 'ETF' }, { value: 'bond', label: 'Bond' },
  { value: 'fund', label: 'Fund' }, { value: 'other', label: 'Other' },
]

export function HoldingForm({ holding, sectorOptions, allowPortfolioLevel, canDelete, defaultSector, onClose }: {
  holding: Holding | null
  sectorOptions: string[]
  allowPortfolioLevel: boolean
  canDelete: boolean
  defaultSector: string | undefined
  onClose: () => void
}) {
  const bondPrice = holding && holding.manual_value !== null && holding.shares ? (Number(holding.manual_value) / Number(holding.shares)) * 100 : null
  const [f, setF] = useState({
    ticker: holding?.ticker ?? '',
    name: holding?.name ?? '',
    sector: holding ? holding.sector ?? '' : defaultSector ?? '',
    asset_type: holding?.asset_type ?? 'equity' as AssetType,
    shares: holding?.shares ? String(holding.shares) : '',
    cost_basis: holding?.cost_basis ? String(holding.cost_basis) : '',
    manual_value: holding?.manual_value ? String(holding.manual_value) : '',
    price: bondPrice !== null ? String(Math.round(bondPrice * 1000) / 1000) : '',
    cusip: holding?.cusip ?? '',
    coupon: holding?.coupon !== null && holding?.coupon !== undefined ? String(holding.coupon) : '',
    maturity_on: holding?.maturity_on ?? '',
    purchased_on: holding?.purchased_on ?? '',
    thesis_url: holding?.thesis_url ?? '',
    notes: holding?.notes ?? '',
  })
  const [lookup, setLookup] = useState('')
  const { run, pending } = useMutation()
  const confirm = useConfirm()
  const hasTicker = Boolean(f.ticker.trim())
  const bond = !hasTicker && f.asset_type === 'bond'

  async function lookupTicker() {
    const t = f.ticker.trim().toUpperCase()
    if (!t) return
    try {
      const res = await fetch(`/api/quotes?symbols=${encodeURIComponent(t)}`)
      const q = (await res.json()).quotes?.[t]
      if (q) {
        setLookup(`${q.name ?? t} · ${money(q.price, true)}`)
        if (!f.name) setF(x => ({ ...x, name: q.name ?? x.name }))
      } else setLookup('No quote found for that ticker.')
    } catch { setLookup('') }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault()
    const shares = f.shares ? Number(f.shares) : 0
    const row: Record<string, unknown> = {
      ticker: f.ticker.trim().toUpperCase() || null,
      name: f.name.trim(),
      sector: f.sector || null,
      asset_type: f.asset_type,
      shares,
      cost_basis: f.cost_basis ? Number(f.cost_basis) : null,
      manual_value: bond
        ? (f.price && shares ? Math.round(shares * Number(f.price)) / 100 : null)
        : !hasTicker && f.manual_value ? Number(f.manual_value) : null,
      purchased_on: f.purchased_on || null,
      thesis_url: f.thesis_url.trim() || null,
      notes: f.notes.trim() || null,
    }
    if (bond) Object.assign(row, { cusip: f.cusip.trim().toUpperCase() || null, coupon: f.coupon ? Number(f.coupon) : null, maturity_on: f.maturity_on || null })
    const supabase = createClient()
    const ok = await run(async () => must(holding
      ? await supabase.from('holdings').update(row).eq('id', holding.id)
      : await supabase.from('holdings').insert(row)), { success: holding ? 'Holding updated' : 'Holding added' })
    if (ok) onClose()
  }

  async function markSold() {
    if (!holding || !(await confirm({ title: `Mark ${holding.ticker ?? holding.name} as sold?`, body: 'It moves to the Closed positions tab, where the sale can be added.', confirmLabel: 'Mark as sold' }))) return
    const ok = await run(async () => must(await createClient().from('holdings').update({ is_active: false, sold_on: todayET() }).eq('id', holding.id)), { success: 'Marked as sold' })
    if (ok) onClose()
  }

  async function remove() {
    if (!holding || !(await confirm({ title: 'Delete this holding?', body: 'Only do this for mistakes. Use "Mark as sold" for real sales so history is kept.', confirmLabel: 'Delete', danger: true }))) return
    const ok = await run(async () => must(await createClient().from('holdings').delete().eq('id', holding.id)), { success: 'Deleted' })
    if (ok) onClose()
  }

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF(x => ({ ...x, [k]: e.target.value }))

  return (
    <Modal
      open
      onClose={onClose}
      title={holding ? `Edit ${holding.ticker ?? holding.name}` : 'Add a holding'}
      wide
      footer={
        <>
          {holding && <button type="button" className="ui-btn ui-btn-ghost" onClick={markSold} style={{ marginRight: 'auto' }}>Mark as sold</button>}
          {holding && canDelete && <button type="button" className="ui-btn ui-btn-danger" onClick={remove}>Delete</button>}
          <button type="button" className="ui-btn ui-btn-secondary" onClick={onClose}>Cancel</button>
          <button type="submit" form="holding-form" className="ui-btn ui-btn-primary" disabled={pending || !f.name.trim()}>{pending ? 'Saving…' : 'Save'}</button>
        </>
      }
    >
      <form id="holding-form" onSubmit={save} className="ui-form-grid">
        <div className="ui-field">
          <label htmlFor="h-ticker">Ticker</label>
          <input id="h-ticker" className="ui-input" value={f.ticker} onChange={set('ticker')} onBlur={lookupTicker} placeholder="AAPL" style={{ textTransform: 'uppercase' }} />
          <span className="ui-hint">{lookup || 'Leave blank for bonds or positions without a ticker.'}</span>
        </div>
        <div className="ui-field">
          <label htmlFor="h-name">Name</label>
          <input id="h-name" className="ui-input" required value={f.name} onChange={set('name')} placeholder="Apple Inc." />
        </div>
        <div className="ui-field">
          <label htmlFor="h-sector">Sector</label>
          <select id="h-sector" className="ui-select" value={f.sector} onChange={set('sector')}>
            {allowPortfolioLevel && <option value="">{PORTFOLIO_LEVEL}</option>}
            {sectorOptions.map(s => <option key={s}>{s}</option>)}
          </select>
        </div>
        <div className="ui-field">
          <label htmlFor="h-type">Type</label>
          <select id="h-type" className="ui-select" value={f.asset_type} onChange={set('asset_type')}>
            {ASSET_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </div>
        {hasTicker ? (
          <>
            <div className="ui-field">
              <label htmlFor="h-shares">Shares</label>
              <input id="h-shares" className="ui-input" type="number" step="any" min="0" value={f.shares} onChange={set('shares')} />
            </div>
            <div className="ui-field">
              <label htmlFor="h-cost">Average cost per share</label>
              <input id="h-cost" className="ui-input" type="number" step="any" min="0" value={f.cost_basis} onChange={set('cost_basis')} placeholder="$" />
            </div>
          </>
        ) : bond ? (
          <>
            <div className="ui-field">
              <label htmlFor="h-face">Face amount ($)</label>
              <input id="h-face" className="ui-input" type="number" step="any" min="0" value={f.shares} onChange={set('shares')} placeholder="10000" />
            </div>
            <div className="ui-field">
              <label htmlFor="h-cusip">CUSIP</label>
              <input id="h-cusip" className="ui-input" value={f.cusip} onChange={set('cusip')} maxLength={9} style={{ textTransform: 'uppercase' }} />
            </div>
            <div className="ui-field">
              <label htmlFor="h-bcost">Cost (per $100 of face)</label>
              <input id="h-bcost" className="ui-input" type="number" step="any" min="0" value={f.cost_basis} onChange={set('cost_basis')} placeholder="98.50" />
            </div>
            <div className="ui-field">
              <label htmlFor="h-bprice">Current price (per $100 of face)</label>
              <input id="h-bprice" className="ui-input" type="number" step="any" min="0" value={f.price} onChange={set('price')} placeholder="99.25" />
            </div>
            <div className="ui-field">
              <label htmlFor="h-coupon">Coupon (%)</label>
              <input id="h-coupon" className="ui-input" type="number" step="any" min="0" max="30" value={f.coupon} onChange={set('coupon')} placeholder="4.25" />
            </div>
            <div className="ui-field">
              <label htmlFor="h-maturity">Maturity date</label>
              <input id="h-maturity" className="ui-input" type="date" value={f.maturity_on} onChange={set('maturity_on')} />
            </div>
            <p className="ui-hint span-2" style={{ marginTop: -6 }}>Update from Fidelity fills these in and keeps the price current.</p>
          </>
        ) : (
          <div className="ui-field span-2">
            <label htmlFor="h-value">Current market value</label>
            <input id="h-value" className="ui-input" type="number" step="any" min="0" value={f.manual_value} onChange={set('manual_value')} placeholder="$" />
            <span className="ui-hint">Update this when you get a new statement. There&apos;s no live price without a ticker.</span>
          </div>
        )}
        <div className="ui-field">
          <label htmlFor="h-date">First bought</label>
          <input id="h-date" className="ui-input" type="date" value={f.purchased_on} onChange={set('purchased_on')} max={todayET()} />
        </div>
        <div className="ui-field">
          <label htmlFor="h-thesis">Pitch / thesis link</label>
          <input id="h-thesis" className="ui-input" type="url" value={f.thesis_url} onChange={set('thesis_url')} placeholder="https://docs.google.com/…" />
        </div>
        <div className="ui-field span-2">
          <label htmlFor="h-notes">Notes</label>
          <textarea id="h-notes" className="ui-textarea" rows={3} value={f.notes} onChange={set('notes')} placeholder="Who pitched it, catalysts, price targets, things to watch…" />
        </div>
      </form>
    </Modal>
  )
}
