import { NextResponse } from 'next/server'
import { getClosesOn } from '@/lib/market'
import { todayET } from '@/lib/format'
import { periodStarts, type PeriodBases } from '@/lib/periods'

// Closing prices at the start of each heatmap window (1W … 3Y) for a list of
// symbols. The browser divides live prices by them, so the returns stay live.
// Public market data. ?d=YYYY-MM-DD (the viewer's day) keeps each day's answer
// separate in Vercel's cache.
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const symbols = (searchParams.get('symbols') ?? '')
    .split(',')
    .map(s => s.trim().toUpperCase())
    .filter(s => /^[A-Z0-9.\-^=]{1,12}$/.test(s))
    .slice(0, 80)
  const today = todayET()
  const starts = periodStarts(today)
  const closes = await getClosesOn(symbols, starts)
  const body: PeriodBases = { today, starts, closes }
  // Starting prices don't change during the day: keep them for hours. If Yahoo
  // didn't answer for some symbols, only briefly, so the next visitor retries.
  const complete = symbols.every(s => s in closes)
  return NextResponse.json(body, {
    headers: { 'Cache-Control': complete ? 'public, s-maxage=21600, stale-while-revalidate=3600' : 'public, s-maxage=60' },
  })
}
