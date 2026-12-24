import 'server-only'
import { unstable_cache } from 'next/cache'
import type { SectorMix } from '@/lib/allocation'
import { getFundSectors, getSecurityInfo } from '@/lib/market'
import type { Holding } from '@/lib/types'

// Portfolio → Allocation compares FIG with the Dow Jones U.S. Total Market
// Index, by standard sector, the way Fidelity does. The index's weights come
// from a fund that follows it, and they land within a point of Fidelity's.
const INDEX_FUND = 'SWTSX' // Schwab Total Stock Market Index Fund

/** The standard sectors: Yahoo's names (letters only) and the ones Fidelity shows. */
const NAMES: Record<string, string> = {
  technology: 'Information Technology',
  financialservices: 'Financials',
  healthcare: 'Health Care',
  consumercyclical: 'Consumer Discretionary',
  consumerdefensive: 'Consumer Staples',
  communicationservices: 'Communication Services',
  industrials: 'Industrials',
  energy: 'Energy',
  utilities: 'Utilities',
  realestate: 'Real Estate',
  basicmaterials: 'Materials',
}
const standard = (yahoo: string): string | undefined => NAMES[yahoo.toLowerCase().replace(/[^a-z]/g, '')]

/** The stocks FIG held in December 2026. A newer one is looked up. */
const STOCKS: Record<string, string> = {
  'Information Technology': 'AAPL AMAT ASML AVGO CRM MSFT MSI MU NVDA PANW TSM',
  Financials: 'CB GS JPM MA',
  'Health Care': 'ABBV MCK REGN TMO VRTX',
  'Consumer Discretionary': 'AMZN MCD TJX',
  'Consumer Staples': 'COST WMT',
  'Communication Services': 'GOOG META',
  Industrials: 'CAT RTX VRT WM',
  Energy: 'LNG',
  Utilities: 'CEG NEE',
  'Real Estate': 'EQIX WELL',
}
const SECTOR_OF = new Map(Object.entries(STOCKS).flatMap(([sector, list]) => list.split(' ').map(ticker => [ticker, sector] as const)))

/** What each fund holds, in percent, for when Yahoo doesn't answer (December 2026).
 *  The index's numbers are the ones Fidelity shows. */
const STAND_IN: Record<string, SectorMix> = {
  [INDEX_FUND]: { technology: 33, financial_services: 13, healthcare: 11, consumer_cyclical: 10, industrials: 9, communication_services: 9, consumer_defensive: 5, energy: 4, realestate: 2, utilities: 2, basic_materials: 2 },
  VB: { industrials: 17.4, technology: 17, healthcare: 14.7, financial_services: 12.4, consumer_cyclical: 12.1, realestate: 7.8, basic_materials: 4.4, energy: 4.2, consumer_defensive: 3.6, utilities: 3.5, communication_services: 2.9 },
  XLF: { financial_services: 98.1, technology: 1.6, industrials: 0.3 },
  XLI: { industrials: 92.7, technology: 6.7, basic_materials: 0.4, consumer_cyclical: 0.2 },
  XME: { basic_materials: 81.3, energy: 11.7, industrials: 6.9 },
}

/** A fund's sectors, remembered for a day. An empty answer throws, so it isn't remembered. */
const liveMix = unstable_cache(async (fund: string) => {
  const mix = await getFundSectors(fund)
  if (!Object.keys(mix).length) throw new Error(`Yahoo gave no sectors for ${fund}`)
  return mix
}, ['fund-sectors'], { revalidate: 86_400 })

/** The same, by standard sector and as shares that add up to one. */
async function fundMix(fund: string): Promise<SectorMix | null> {
  const mix = await liveMix(fund).catch(() => STAND_IN[fund])
  const known = Object.entries(mix ?? {}).filter(([sector]) => standard(sector))
  const total = known.reduce((sum, [, share]) => sum + share, 0)
  return total > 0 ? Object.fromEntries(known.map(([sector, share]) => [standard(sector)!, share / total])) : null
}

/** The index's sectors, and those of every stock and fund FIG holds, by ticker.
 *  A holding whose sector isn't known is left out. */
export async function loadSectorMixes(holdings: Pick<Holding, 'ticker' | 'asset_type'>[]): Promise<{ index: SectorMix; mixes: Record<string, SectorMix> }> {
  const held = new Map(holdings.filter(h => h.ticker && h.asset_type !== 'bond').map(h => [h.ticker!.trim().toUpperCase(), h.asset_type]))
  const isFund = (ticker: string) => ['etf', 'fund'].includes(held.get(ticker)!)
  const [index, info] = await Promise.all([
    fundMix(INDEX_FUND),
    getSecurityInfo([...held.keys()].filter(t => !isFund(t) && !SECTOR_OF.has(t))),
  ])
  const mixes = await Promise.all([...held.keys()].map(async ticker => {
    if (isFund(ticker)) return [ticker, await fundMix(ticker)] as const
    const sector = SECTOR_OF.get(ticker) ?? standard(info[ticker]?.sector ?? '')
    return [ticker, sector ? { [sector]: 1 } : null] as const
  }))
  return { index: index!, mixes: Object.fromEntries(mixes.filter((m): m is [string, SectorMix] => m[1] !== null)) }
}
