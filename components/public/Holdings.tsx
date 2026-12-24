'use client'
// What the fund holds, on the public website: a few stocks for the homepage
// and the whole list for the Holdings page. Prices update by themselves while
// the market is open. Share counts, costs and returns are never sent here.
import { money, pct, priceTime } from '@/lib/format'
import type { PublicHolding, Quote } from '@/lib/types'
import { useLiveQuotes } from '@/components/portal/live-quotes'
import { StockLogo } from '@/components/portal/StockLogo'

const quoteOf = (quotes: Record<string, Quote>, h: PublicHolding): Quote | undefined => quotes[h.ticker?.trim().toUpperCase() ?? '']

/** Today's change in dollars and percent, and the color for it. */
function today(q: Quote | undefined) {
  if (!q || q.change === null) return { tone: '', dollars: '—', percent: '—' }
  if (Math.abs(q.change) < 0.005) return { tone: '', dollars: '0.00', percent: '0.00%' }
  const up = q.change > 0
  return { tone: up ? 'up' : 'down', dollars: `${up ? '+' : ''}${q.change.toFixed(2)}`, percent: pct(q.changePct) }
}

/** Stocks with their logo, price and change, which appear once they're fetched. */
export function HoldingTiles({ stocks }: { stocks: PublicHolding[] }) {
  const quotes = useLiveQuotes(stocks.map(s => s.ticker))
  return (
    <ul className="holding-tiles">
      {stocks.map(s => {
        const q = quoteOf(quotes, s)
        const { tone, percent } = today(q)
        return (
          <li key={s.ticker}>
            <StockLogo symbol={s.ticker} name={s.name} size={40} />
            <span className="holding-tile-who"><strong>{s.ticker}</strong><span>{s.name}</span></span>
            <span className="holding-tile-price" aria-live="off">{q && <>{money(q.price, true)} <span className={tone}>{percent}</span></>}</span>
          </li>
        )
      })}
    </ul>
  )
}

/** Every holding, sector by sector. To fit on phones, the sector becomes a
 *  heading and the change in dollars goes under the percent. */
export function HoldingsTable({ holdings, quotes: initial }: { holdings: PublicHolding[]; quotes: Record<string, Quote> }) {
  const quotes = useLiveQuotes(holdings.map(h => h.ticker), initial)
  const sectors = new Map<string, PublicHolding[]>()
  for (const h of holdings) {
    const sector = h.sector ?? (h.asset_type === 'etf' ? 'ETFs' : 'Other')
    sectors.set(sector, [...(sectors.get(sector) ?? []), h])
  }
  const asOf = priceTime(Math.max(...holdings.map(h => quoteOf(quotes, h)?.time ?? 0)))

  return (
    <div className="holdings-table-wrap">
      <table className="holdings-table">
        <thead>
          <tr>
            <th>Symbol</th>
            <th className="wide">Sector</th>
            <th>Stock Name</th>
            <th className="num"><span className="wide">Current </span>Price</th>
            <th className="num wide">Price Change</th>
            <th className="num">% Change</th>
          </tr>
        </thead>
        {[...sectors.entries()].map(([sector, list]) => (
          <tbody key={sector}>
            <tr className="holdings-sector"><th colSpan={4} scope="rowgroup">{sector}</th></tr>
            {list.map(h => {
              const q = quoteOf(quotes, h)
              const { tone, dollars, percent } = today(q)
              return (
                <tr key={h.ticker ?? h.name}>
                  <td className="gray sym">{h.ticker}</td>
                  <td className="gray wide">{sector}</td>
                  <td><span className="holdings-name"><StockLogo symbol={h.ticker} name={h.name} type={h.asset_type} size={28} />{h.name}</span></td>
                  <td className="num">{money(q?.price, true)}</td>
                  <td className={`num wide ${tone}`}>{dollars}</td>
                  <td className={`num ${tone}`}>{percent}{q && <small>{dollars}</small>}</td>
                </tr>
              )
            })}
          </tbody>
        ))}
      </table>
      <p className="holdings-note">{asOf ? `Prices as of ${asOf} and may be delayed. Changes are since the previous day’s close.` : 'Prices aren’t available right now.'}</p>
    </div>
  )
}
