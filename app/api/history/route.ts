import { NextResponse } from 'next/server'
import { getChart } from '@/lib/market'
import { isDay } from '@/lib/format'
import { isSymbol } from '@/lib/markets'
import { isRange } from '@/lib/ranges'

// Prices for the charts on the Dashboard and in the Sector Workspace: one
// symbol over one range (lib/ranges.ts). `from` is the day FIG first bought it,
// for "Since bought". Public market data.
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const symbol = (searchParams.get('symbol') ?? '').trim().toUpperCase()
  const range = searchParams.get('range')
  const from = searchParams.get('from')
  if (!isSymbol(symbol) || !isRange(range) || (from !== null && !isDay(from))) {
    return NextResponse.json({ error: 'Unknown symbol, range or date.' }, { status: 400 })
  }
  const chart = await getChart(symbol, range, from)
  // Vercel's edge shares each answer between everyone looking at the same chart.
  // The chart adds the live price at the end itself.
  const seconds = range === '1d' ? 60 : range === '1w' ? 300 : 1800
  return NextResponse.json({ chart }, { headers: { 'Cache-Control': chart ? `public, s-maxage=${seconds}` : 'no-store' } })
}
