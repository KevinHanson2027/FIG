'use client'
// What FIG owns of one stock, fund or bond: when it was bought, what it cost,
// what it's worth and how that compares with the S&P 500. It opens under a row
// of the holdings table, and sits under the chart in the Sector Workspace.
import { ExternalLink, Pencil } from 'lucide-react'
import { bondYields, priceUnit, type Position } from '@/lib/portfolio'
import { day, heldFor, money, num, pct } from '@/lib/format'
import type { Holding } from '@/lib/types'
import { ASSET_TYPES } from './HoldingForm'

export const isBond = (h: Pick<Holding, 'asset_type' | 'ticker'>) => priceUnit(h) !== 1

/** Under the ticker: the company, or a bond's terms. */
export function holdingNote(p: Position) {
  if (p.ticker) return p.name
  if (isBond(p)) return [p.coupon !== null && p.coupon !== undefined ? `${num(p.coupon, 3)}%` : null, p.maturity_on ? `due ${p.maturity_on.slice(0, 4)}` : null, 'Bond'].filter(Boolean).join(' · ')
  return ASSET_TYPES.find(t => t.value === p.asset_type)?.label ?? ''
}

const signedMoney = (v: number, cents = false) => `${v >= 0 ? '+' : '−'}${money(Math.abs(v), cents)}`

export function Change({ v }: { v: number | null }) {
  if (v === null) return <span className="ui-muted">—</span>
  return <span className={v > 0 ? 'ui-up' : v < 0 ? 'ui-down' : 'ui-muted'}>{pct(v).replace('-', '−')}</span>
}

export function Gain({ value, fraction, cents }: { value: number | null; fraction: number | null; cents?: boolean }) {
  if (value === null) return <span className="ui-muted">—</span>
  return <span className={value >= 0 ? 'ui-up' : 'ui-down'}>{signedMoney(value, cents)}<span className="cell-sub" style={{ color: 'inherit' }}>{pct(fraction).replace('-', '−')}</span></span>
}

function Fact({ k, v, sub }: { k: string; v: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <div>
      <dt>{k}</dt>
      <dd>{v}{sub !== undefined && sub !== null && sub !== '' && <span className="cell-sub">{sub}</span>}</dd>
    </div>
  )
}

/** Every purchase FIG still holds, when it bought more than once. */
function Purchases({ p }: { p: Position }) {
  if (!p.buys || p.buys.length < 2) return null
  return (
    <div className="holding-buys">
      <h4>Every purchase</h4>
      <table className="ui-table">
        <thead><tr><th>Bought</th><th className="num">Shares</th><th className="num">Price paid</th><th className="num hide-sm">Cost</th><th className="num">Gain</th></tr></thead>
        <tbody>
          {p.buys.map(b => (
            <tr key={b.date}>
              <td className="nowrap">{day(b.date)}</td>
              <td className="num">{num(b.shares, 3)}</td>
              <td className="num">{money(b.cost / b.shares, true)}</td>
              <td className="num hide-sm">{money(b.cost, true)}</td>
              <td className="num"><Change v={p.price !== null && b.cost > 0 ? (p.price * b.shares) / b.cost - 1 : null} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function HoldingDetails({ p, spy, today, showPrice = true, onEdit }: {
  p: Position
  /** What the same money would have returned in the S&P 500, bought on the same dates. */
  spy: number | null
  today: string
  /** Off where the price is already on screen. */
  showPrice?: boolean
  onEdit?: () => void
}) {
  const bond = isBond(p)
  const yields = bond ? bondYields(p.price, p.coupon ?? null, p.maturity_on ?? null, today) : null
  const range = p.ticker && p.high52 && p.low52 && p.price !== null && p.high52 > p.low52
    ? Math.min(1, Math.max(0, (p.price - p.low52) / (p.high52 - p.low52))) : null
  const ahead = spy !== null && p.gainPct !== null ? p.gainPct - spy : null
  const since = p.buys?.[0].date ?? p.purchased_on
  const several = p.buys !== null && p.buys.length > 1
  const thesis = p.thesis_url && /^https?:\/\//.test(p.thesis_url) ? p.thesis_url : null

  return (
    <div className="holding-detail-body">
      <dl className="holding-facts">
        <Fact k={p.buys && !several ? 'Bought' : 'First bought'} v={since ? day(since) : 'Not recorded'}
          sub={!since ? undefined : since >= today ? 'Today' : `Held ${heldFor(since, today)}`} />
        <Fact k={bond ? 'Face amount' : 'Shares'} v={bond ? money(p.shares) : num(p.shares, 4)} />
        <Fact k="Average cost" v={p.cost_basis === null ? '—' : bond ? `${num(p.cost_basis, 3)} per $100` : money(p.cost_basis, true)}
          sub={p.cost !== null ? `${money(p.cost, true)} total` : undefined} />
        <Fact k="Market value" v={money(p.value, true)} sub={p.weight !== null ? `${(p.weight * 100).toFixed(2)}% of the fund` : undefined} />
        <Fact k="Gain" v={p.gain === null ? '—' : <span className={p.gain >= 0 ? 'ui-up' : 'ui-down'}>{signedMoney(p.gain, true)}</span>}
          sub={p.gainPct !== null ? pct(p.gainPct).replace('-', '−') : undefined} />
        {ahead !== null && (
          <Fact k="vs. S&P 500"
            v={<span className={ahead >= 0 ? 'ui-up' : 'ui-down'}>{ahead >= 0 ? 'Ahead' : 'Behind'} by {Math.abs(ahead * 100).toFixed(1)} pts</span>}
            sub={`S&P 500 ${pct(spy, 1).replace('-', '−')}${several ? ', same dates' : ' since then'}`} />
        )}
        {showPrice && (
          <Fact k="Price" v={p.price === null ? '—' : bond ? `${num(p.price, 3)} per $100` : money(p.price, true)}
            sub={p.ticker
              ? p.priceSource === 'fidelity' ? 'From the last Fidelity file (no live price)'
                : <><Change v={p.dayChangePct} /> {p.boughtToday ? 'since bought today' : 'today'}{p.dayChange !== null && <span className="nowrap"> ({signedMoney(p.dayChange)})</span>}</>
              : bond ? 'From Fidelity' : undefined} />
        )}
        {range !== null && (
          <Fact k="52-week range"
            v={<span className="range52" role="img" aria-label={`${Math.round(range * 100)}% of the way from the 52-week low to the high`}><span style={{ left: `${range * 100}%` }} /></span>}
            sub={`${money(p.low52, true)} – ${money(p.high52, true)}`} />
        )}
        {bond && (
          <>
            <Fact k="Coupon" v={p.coupon !== null && p.coupon !== undefined ? `${num(p.coupon, 3)}%` : '—'}
              sub={p.coupon && p.shares ? `${money((p.shares * p.coupon) / 100)} a year` : undefined} />
            <Fact k="Matures" v={p.maturity_on ? day(p.maturity_on) : '—'} sub={yields?.years && yields.years > 0 ? `In ${yields.years.toFixed(1)} years` : undefined} />
            <Fact k="Yield to maturity" v={yields?.toMaturity !== null && yields?.toMaturity !== undefined ? `≈ ${(yields.toMaturity * 100).toFixed(2)}%` : '—'}
              sub={yields?.current ? `${(yields.current * 100).toFixed(2)}% current yield` : undefined} />
            {p.cusip && <Fact k="CUSIP" v={p.cusip} />}
          </>
        )}
      </dl>
      <Purchases p={p} />
      {(p.notes || thesis) && (
        <div className="holding-extra">
          {thesis && (
            <a href={thesis} target="_blank" rel="noopener noreferrer" className="ui-btn ui-btn-secondary ui-btn-sm" onClick={e => e.stopPropagation()}>
              <ExternalLink size={14} /> Pitch / thesis
            </a>
          )}
          {p.notes && <p>{p.notes}</p>}
        </div>
      )}
      {onEdit && (
        <div className="show-sm" style={{ marginTop: 16 }}>
          <button type="button" className="ui-btn ui-btn-secondary ui-btn-sm" onClick={e => { e.stopPropagation(); onEdit() }}><Pencil size={14} /> Edit holding</button>
        </div>
      )}
    </div>
  )
}
