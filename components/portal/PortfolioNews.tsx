// Headlines for the portfolio, or for one sector's holdings (plus its
// benchmark ETF). Server Component: wrap it in <Suspense key={sector}>.
import { loadPortfolio } from '@/lib/holdings'
import { getNews } from '@/lib/market'
import { getSectors } from '@/lib/data'
import { NewsList } from './NewsList'

export const ALL_SECTORS = 'all'

export async function PortfolioNews({ sector, limit = 8 }: { sector: string; limit?: number }) {
  const [{ portfolio }, sectors] = await Promise.all([loadPortfolio(), getSectors()])
  const pool = sector === ALL_SECTORS ? portfolio.positions : portfolio.positions.filter(p => p.sector === sector)
  const top = [...pool].filter(p => p.ticker).sort((a, b) => (b.value ?? 0) - (a.value ?? 0)).slice(0, 10)
  const bench = sectors.find(s => s.name === sector)?.benchmark
  const tickers = top.map(p => p.ticker!)
  const names = Object.fromEntries(top.map(p => [p.ticker!.toUpperCase(), p.name]))
  const news = await getNews(bench ? [...tickers, bench] : tickers, limit, names)
  return <NewsList items={news} empty="No recent headlines for these holdings." />
}

/** Options for a sector filter: the whole portfolio, then each investment sector. */
export function newsOptions(investment: string[]) {
  return [{ value: ALL_SECTORS, label: 'All sectors' }, ...investment.map(s => ({ value: s, label: s }))]
}
