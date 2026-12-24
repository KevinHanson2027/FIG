'use server'
import { randomUUID } from 'node:crypto'
import { revalidatePath } from 'next/cache'
import { assertMember } from '@/lib/auth'
import { PORTFOLIO_EDITORS } from '@/lib/roles'
import { createClient } from '@/lib/supabase/server'
import { getSectors, getSettings } from '@/lib/data'
import { getHistory, getSecurityInfo } from '@/lib/market'
import { loadClosedTrades, loadSnapshots } from '@/lib/holdings'
import { withoutSale, type SoldHolding } from '@/lib/closed'
import { money, todayET } from '@/lib/format'
import { purchasesOf, samePurchases, type PurchaseBook } from '@/lib/purchases'
import {
  normalizeSymbol, planClosed, planDates, planPositions, planReturns, planValues, readFidelityFile,
  type ClosedFile, type CurrentHolding, type DatesFile, type ImportChoices, type ImportPlan, type PositionFields, type PositionsFile,
} from '@/lib/fidelity'

// "Update from Fidelity" at the top of Portfolio. The browser sends the CSV
// text; the server reads it, compares it with the portal's holdings and
// returns a preview. Applying re-reads the same text, so only the choices made
// in the preview come from the browser. Writes go through the member's own
// session, so Row Level Security still decides what they may change.

const MAX_CHARS = 900_000
const SCHEMA = 'The database needs the latest update first: open Supabase → SQL Editor, paste supabase/schema.sql from the repo, and run it. Then try again.'

type Input = { text: string; filename: string; account?: number }
export type PreviewResult = { ok: true; plan: ImportPlan } | { ok: false; error: string }
export type ApplyResult = { ok: true; message: string } | { ok: false; error: string }

type Row = PositionFields & {
  id: string
  name: string
  sector: string | null
  purchased_on: string | null
  is_active: boolean
  sold_on: string | null
}

function friendly(message: string) {
  if (/cusip|coupon|maturity_on/.test(message) && /column|schema cache/i.test(message)) return SCHEMA
  if (/closed_trades_once/.test(message)) return 'One of these sales is already in Closed positions with the same dates. Edit that one instead.'
  if (/holdings_active_(ticker|cusip)|duplicate key/i.test(message)) return 'Two current holdings would end up with the same ticker or CUSIP. Mark the old one as sold, then try again.'
  if (/row-level security|permission denied/i.test(message)) return 'Your roles don’t allow changing every holding. Ask a co-president to run the import.'
  return message
}

async function prepare(input: Input) {
  const viewer = await assertMember()
  if (!viewer.access.canManagePpg) throw new Error(`Only ${PORTFOLIO_EDITORS} can update holdings from Fidelity.`)
  const text = typeof input?.text === 'string' ? input.text : ''
  if (!text.trim()) throw new Error('That file is empty.')
  if (text.length > MAX_CHARS) throw new Error('That file is too large to be a Fidelity export.')
  const file = readFidelityFile(text, String(input.filename ?? '').slice(0, 200))
  if (!file) throw new Error('This doesn’t look like a Fidelity file. Use the CSV from Positions (or its Closed positions view), or from Activity & Orders → History.')

  const supabase = await createClient()
  const { data, error } = await supabase.from('holdings').select('*').eq('is_active', true)
  if (error) throw new Error(error.message)
  if (data?.length && !('cusip' in data[0])) throw new Error(SCHEMA)
  const current = (data ?? []) as CurrentHolding[]
  return { viewer, supabase, file, current }
}

async function positionsPlan(file: PositionsFile, account: number | undefined, current: CurrentHolding[]) {
  const [sectorRows, settings] = await Promise.all([getSectors(), getSettings()])
  const sectors = sectorRows.filter(s => s.kind === 'investment').map(s => s.name)
  const cash = Number(settings.portfolio.cash) || 0
  // Look up names and sectors only for tickers the portal doesn't hold yet.
  const first = planPositions(file, account, current, {}, sectors, cash)
  const fresh = first.added.filter(a => a.fields.ticker).map(a => a.key)
  const info = fresh.length ? await getSecurityInfo(fresh) : {}
  return { plan: planPositions(file, account, current, info, sectors, cash), sectors, settings }
}

async function closedPlan(file: ClosedFile, account: number | undefined, current: CurrentHolding[], supabase: Awaited<ReturnType<typeof createClient>>) {
  const [trades, { data, error }] = await Promise.all([
    loadClosedTrades(),
    supabase.from('holdings').select('id, ticker, cusip, name, asset_type, shares, cost_basis, purchased_on, sold_on').eq('is_active', false)
      .order('sold_on', { ascending: false, nullsFirst: false }).limit(200),
  ])
  if (trades === null) throw new Error(SCHEMA)
  if (error) throw new Error(error.message)
  const sold = withoutSale((data ?? []) as SoldHolding[], trades)
  const known = new Set([...trades.map(t => t.symbol), ...current.map(h => h.ticker), ...sold.map(h => h.ticker)])
  const first = planClosed(file, account, trades, current, sold, {})
  // Look up names only for stocks the portal has never held.
  const fresh = first.partial ? [] : first.added.filter(a => !known.has(a.symbol)).map(a => normalizeSymbol(a.symbol))
  const info = fresh.length ? await getSecurityInfo(fresh) : {}
  return { plan: planClosed(file, account, trades, current, sold, info), trades }
}

export async function previewHoldingsImport(input: Input): Promise<PreviewResult> {
  try {
    const { supabase, file, current } = await prepare(input)
    if (file.kind === 'dates') return { ok: true, plan: planDates(file, current, (await getSettings()).portfolio.purchases) }
    if (file.kind === 'closed') return { ok: true, plan: (await closedPlan(file, input.account, current, supabase)).plan }
    if (file.kind === 'values') return { ok: true, plan: planValues(file, (await loadSnapshots()).map(s => s.snapshot_date), todayET()) }
    if (file.kind === 'returns') return { ok: true, plan: planReturns(file) }
    const { plan } = await positionsPlan(file, input.account, current)
    return { ok: true, plan }
  } catch (e) {
    return { ok: false, error: friendly((e as Error).message) }
  }
}

function rowFor(h: CurrentHolding, changes: Partial<Row> = {}): Row {
  return {
    id: h.id, ticker: h.ticker ?? null, cusip: h.cusip ?? null, name: h.name, sector: h.sector ?? null,
    asset_type: h.asset_type, shares: Number(h.shares ?? 0), cost_basis: h.cost_basis ?? null,
    manual_value: h.manual_value ?? null, coupon: h.coupon ?? null, maturity_on: h.maturity_on ?? null,
    purchased_on: h.purchased_on ?? null, is_active: true, sold_on: null, ...changes,
  }
}

const validDay = (d: unknown, today: string) =>
  typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && d <= today ? d : null

export async function applyHoldingsImport(input: Input & { choices?: ImportChoices }): Promise<ApplyResult> {
  try {
    const { viewer, supabase, file, current } = await prepare(input)
    const choices = input.choices ?? {}
    const today = todayET()
    const byId = new Map(current.map(h => [h.id, h]))
    const rows: Row[] = []

    if (file.kind === 'dates') {
      const { portfolio } = await getSettings()
      const saved = portfolio.purchases ?? {}
      const plan = planDates(file as DatesFile, current, saved)
      const chosen = new Set(Array.isArray(choices.dates) ? choices.dates : plan.items.filter(i => i.ok).map(i => i.id))
      // Purchases of anything FIG no longer holds are dropped here.
      const purchases: PurchaseBook = Object.fromEntries(Object.entries(saved).filter(([id]) => byId.has(id)))
      const through = file.source === 'history' && file.range.to && file.range.to < today ? file.range.to : today
      let changed = 0
      let listed = 0
      for (const item of plan.items) {
        const h = byId.get(item.id)!
        const date = validDay(item.date, today)
        if (!chosen.has(item.id) || !date) continue
        if (date !== item.current) rows.push(rowFor(h, { purchased_on: date }))
        if (item.buys?.every(b => validDay(b.date, today)) && !samePurchases(item.buys, purchasesOf(h, saved))) {
          purchases[item.id] = { through, buys: item.buys }
          listed++
        }
        changed++
      }
      if (changed === 0) return { ok: true, message: 'Nothing to change.' }
      if (rows.length) {
        const { error } = await supabase.from('holdings').upsert(rows, { onConflict: 'id' })
        if (error) return { ok: false, error: friendly(error.message) }
      }
      if (listed) {
        const { error } = await supabase.from('settings').upsert({ key: 'portfolio', value: { ...portfolio, purchases } }, { onConflict: 'key' })
        if (error) return { ok: false, error: `The dates were saved, but not each purchase: ${friendly(error.message)}` }
      }
      revalidatePath('/portal', 'layout')
      return { ok: true, message: `Updated purchase dates for ${changed} holding${changed === 1 ? '' : 's'}.` }
    }

    if (file.kind === 'returns') {
      const { portfolio } = await getSettings()
      const saved = portfolio.returns ?? {}
      const returns = {
        ...saved,
        ...(file.months ? { months: { ...saved.months, ...file.months } } : {}),
        ...(file.periods && !(saved.periods && saved.periods.through > file.through) ? { periods: { through: file.through, values: file.periods } } : {}),
      }
      const { error } = await supabase.from('settings').upsert({ key: 'portfolio', value: { ...portfolio, returns } }, { onConflict: 'key' })
      if (error) return { ok: false, error: friendly(error.message) }
      revalidatePath('/portal', 'layout')
      return { ok: true, message: 'Performance now follows Fidelity’s returns.' }
    }

    if (file.kind === 'values') {
      const plan = planValues(file, [], today)
      const spy = await getHistory('SPY', '10y', true)
      if (!spy) return { ok: false, error: 'Market data didn’t load. Try again in a minute.' }
      const close = new Map(spy.dates.map((d, i) => [d, spy.closes[i]]))
      const values = file.days.filter(d => d.date <= today).map(d => ({
        snapshot_date: d.date, total_value: d.value, invested_value: Math.round((d.value - d.cash) * 100) / 100, cash: d.cash, benchmark_close: close.get(d.date) ?? null,
      }))
      for (let i = 0; i < values.length; i += 500) {
        const { error } = await supabase.from('portfolio_snapshots').upsert(values.slice(i, i + 500), { onConflict: 'snapshot_date' })
        if (error) return { ok: false, error: friendly(error.message) }
      }
      revalidatePath('/portal', 'layout')
      return { ok: true, message: `Added the fund’s value on ${plan.days.toLocaleString('en-US')} days.` }
    }

    if (file.kind === 'closed') {
      const { plan, trades } = await closedPlan(file, choices.account ?? input.account, current, supabase)
      if (plan.partial) return { ok: false, error: 'This file doesn’t go back to FIG’s first sale, so new sales can’t be told apart. Download it again from January 1, 2013.' }
      const add: Record<string, unknown>[] = []
      const extend: { id: string; row: Record<string, unknown> }[] = []
      for (const sale of plan.added) {
        const choice = choices.sales?.[sale.key]
        const sold_on = validDay(choice?.sold_on, today)
        if (!sold_on) continue
        const acquired_on = validDay(choice?.acquired_on, today)
        if (acquired_on && acquired_on > sold_on) return { ok: false, error: `${sale.symbol}: the sold date is before the bought date.` }
        const shares = Number(choice?.shares) > 0 ? Number(choice!.shares) : null
        // Part of a sale that's already listed: add this to it instead of listing the same dates twice.
        const same = trades.find(t => t.symbol === sale.symbol && t.acquired_on === acquired_on && t.sold_on === sold_on)
        if (same) {
          extend.push({ id: same.id, row: {
            cost: same.cost === null && sale.cost === null ? null : Math.round(((same.cost ?? 0) + (sale.cost ?? 0)) * 100) / 100,
            proceeds: Math.round((same.proceeds + sale.proceeds) * 100) / 100,
            shares: same.shares !== null && shares !== null ? same.shares + shares : null,
          } })
        } else {
          add.push({ symbol: sale.symbol, name: sale.name.slice(0, 200), asset_type: sale.asset_type, acquired_on, sold_on, shares, cost: sale.cost, proceeds: sale.proceeds })
        }
      }
      const count = add.length + extend.length
      if (count === 0) return { ok: true, message: 'Nothing to change.' }
      if (add.length) {
        const { error } = await supabase.from('closed_trades').insert(add)
        if (error) return { ok: false, error: friendly(error.message) }
      }
      for (const { id, row } of extend) {
        const { error } = await supabase.from('closed_trades').update(row).eq('id', id)
        if (error) return { ok: false, error: friendly(error.message) }
      }
      revalidatePath('/portal', 'layout')
      return { ok: true, message: `Added ${count} sale${count === 1 ? '' : 's'} to Closed positions.` }
    }

    const { plan, sectors, settings } = await positionsPlan(file, choices.account ?? input.account, current)
    const missingIds = new Set(plan.missing.map(m => m.id))
    const claimed = new Set<string>()
    let added = 0
    let linked = 0

    for (const u of plan.updates) rows.push(rowFor(byId.get(u.id)!, u.after))
    for (const a of plan.added) {
      const choice = choices.added?.[a.key]
      const matchId = choice ? choice.matchId : a.suggest
      const purchased = validDay(choice ? choice.purchased_on : a.purchased_on, today)
      if (matchId && missingIds.has(matchId) && !claimed.has(matchId)) {
        // Same security the portal already lists (a bond entered by hand, a new ticker): keep its name and sector.
        claimed.add(matchId)
        const h = byId.get(matchId)!
        rows.push(rowFor(h, { ...a.fields, asset_type: a.fields.asset_type === 'bond' ? 'bond' : h.asset_type, ...(purchased ? { purchased_on: purchased } : {}) }))
        linked++
        continue
      }
      const sector = choice ? choice.sector : a.sector
      rows.push({
        id: randomUUID(), name: a.name.slice(0, 200), sector: sector && sectors.includes(sector) ? sector : null,
        ...a.fields, purchased_on: purchased, is_active: true, sold_on: null,
      })
      added++
    }
    const sell = new Set(Array.isArray(choices.sell) ? choices.sell : plan.sellByDefault ? plan.missing.map(m => m.id) : [])
    let sold = 0
    for (const m of plan.missing) {
      if (claimed.has(m.id) || !sell.has(m.id)) continue
      rows.push(rowFor(byId.get(m.id)!, { is_active: false, sold_on: validDay(plan.asOf.date, today) ?? today }))
      sold++
    }

    if (rows.length) {
      const { error } = await supabase.from('holdings').upsert(rows, { onConflict: 'id' })
      if (error) return { ok: false, error: friendly(error.message) }
    }
    const portfolio = {
      ...settings.portfolio,
      cash: plan.cash.after,
      fidelity: { as_of: plan.asOf.date, label: plan.asOf.label, imported_at: new Date().toISOString(), imported_by: viewer.member.name, prices: plan.prices },
    }
    const { error: cashError } = await supabase.from('settings').upsert({ key: 'portfolio', value: portfolio }, { onConflict: 'key' })
    if (cashError) return { ok: false, error: `Holdings were updated, but cash wasn’t: ${friendly(cashError.message)}` }

    revalidatePath('/portal', 'layout')
    revalidatePath('/holdings')
    const parts = [
      `updated ${plan.updates.length + linked} holding${plan.updates.length + linked === 1 ? '' : 's'}`,
      added ? `added ${added}` : '',
      sold ? `marked ${sold} as sold` : '',
      `cash is ${money(plan.cash.after, true)}`,
    ].filter(Boolean)
    return { ok: true, message: `Done: ${parts.join(', ')}.` }
  } catch (e) {
    return { ok: false, error: friendly((e as Error).message) }
  }
}
