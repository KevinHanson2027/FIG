import 'server-only'
import { unstable_cache } from 'next/cache'
import { priceWeights, type DowStock } from '@/lib/allocation'
import { guessSector } from '@/lib/fidelity'
import { getIndexMembers, getQuotes, getSecurityInfo } from '@/lib/market'

// The Dow Jones Industrial Average, sorted into FIG's sectors. The index is 30
// companies weighted by share price, so today's prices give today's weights.
// Yahoo names the 30 companies; the list below has their short names and Yahoo
// sectors, and stands in when Yahoo doesn't answer.

/** The Dow since June 2026. Amazon and Alphabet are down as technology because
 *  that's where FIG files them, and Disney with the consumer companies. */
const DOW: Record<string, [name: string, sector: string]> = {
  AAPL: ['Apple', 'Technology'],
  AMGN: ['Amgen', 'Healthcare'],
  AMZN: ['Amazon', 'Technology'],
  AXP: ['American Express', 'Financial Services'],
  BA: ['Boeing', 'Industrials'],
  CAT: ['Caterpillar', 'Industrials'],
  CRM: ['Salesforce', 'Technology'],
  CSCO: ['Cisco', 'Technology'],
  CVX: ['Chevron', 'Energy'],
  DIS: ['Disney', 'Consumer Cyclical'],
  GOOGL: ['Alphabet', 'Technology'],
  GS: ['Goldman Sachs', 'Financial Services'],
  HD: ['Home Depot', 'Consumer Cyclical'],
  HON: ['Honeywell', 'Industrials'],
  IBM: ['IBM', 'Technology'],
  JNJ: ['Johnson & Johnson', 'Healthcare'],
  JPM: ['JPMorgan Chase', 'Financial Services'],
  KO: ['Coca-Cola', 'Consumer Defensive'],
  MCD: ['McDonald’s', 'Consumer Cyclical'],
  MMM: ['3M', 'Industrials'],
  MRK: ['Merck', 'Healthcare'],
  MSFT: ['Microsoft', 'Technology'],
  NKE: ['Nike', 'Consumer Cyclical'],
  NVDA: ['Nvidia', 'Technology'],
  PG: ['Procter & Gamble', 'Consumer Defensive'],
  SHW: ['Sherwin-Williams', 'Basic Materials'],
  TRV: ['Travelers', 'Financial Services'],
  UNH: ['UnitedHealth', 'Healthcare'],
  V: ['Visa', 'Financial Services'],
  WMT: ['Walmart', 'Consumer Defensive'],
}

/** Today's 30 companies, remembered for a day. An answer that isn't 30 tickers
 *  throws, so it isn't remembered. */
const yahooMembers = unstable_cache(async () => {
  const list = [...new Set(await getIndexMembers('^DJI'))]
  if (list.length !== 30 || !list.every(s => /^[A-Z]{1,5}([.-][A-Z])?$/.test(s))) throw new Error('Yahoo’s list of the Dow’s companies looks wrong')
  return list
}, ['dow-members'], { revalidate: 86_400 })

/** Every company in the Dow, largest weight first. A company FIG holds counts
 *  under the sector FIG gave it. Null when a price didn't load. */
export async function loadDow(held: { ticker: string | null; sector: string | null }[], sectors: string[]): Promise<DowStock[] | null> {
  const members = await yahooMembers().catch(() => Object.keys(DOW))
  const [quotes, info] = await Promise.all([
    getQuotes(members),
    getSecurityInfo(members.filter(s => !DOW[s])), // companies that joined after the list above was written
  ])
  const weights = priceWeights(members, s => quotes[s]?.price)
  if (!weights) return null
  const figSector = new Map(held.flatMap(h => (h.ticker && h.sector ? [[h.ticker.trim().toUpperCase(), h.sector]] : []) as [string, string][]))
  return members.map(symbol => {
    const [name, sector] = DOW[symbol] ?? [info[symbol]?.name ?? symbol, info[symbol]?.sector ?? null]
    return {
      symbol,
      name,
      sector: figSector.get(symbol) ?? guessSector({ bond: false }, { name, sector, type: 'equity' }, sectors) ?? 'Other',
      weight: weights[symbol],
    }
  }).sort((a, b) => b.weight - a.weight)
}
