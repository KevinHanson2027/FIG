import { NextResponse } from 'next/server'
import { getQuotes } from '@/lib/market'

// Live quotes for the portal: the portfolio's holdings and market lines (every
// 10 seconds while the market is open), ticker lookups and the market tools.
// Public data, but limited to a sane number of well-formed symbols.
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const symbols = (searchParams.get('symbols') ?? 'SPY,QQQ,DIA')
    .split(',')
    .map(s => s.trim().toUpperCase())
    .filter(s => /^[A-Z0-9.\-^=]{1,12}$/.test(s))
    .slice(0, 80)
  const quotes = await getQuotes(symbols)
  // Vercel's edge keeps each answer for 5 seconds, so everyone watching the
  // same page shares one lookup, and prices are never more than a few seconds old.
  return NextResponse.json({ quotes }, { headers: { 'Cache-Control': 'public, s-maxage=5' } })
}
