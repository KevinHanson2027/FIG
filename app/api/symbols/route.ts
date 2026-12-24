import { NextResponse } from 'next/server'
import { searchSymbols } from '@/lib/market'

// Stocks, funds and indexes matching what's typed in the Dashboard's search
// box. Public market data; matches hardly ever change, so they're kept a day.
export async function GET(request: Request) {
  const query = (new URL(request.url).searchParams.get('q') ?? '').replace(/\s+/g, ' ').trim().slice(0, 40)
  const matches = query ? await searchSymbols(query) : []
  return NextResponse.json({ matches }, { headers: { 'Cache-Control': matches.length ? 'public, s-maxage=86400' : 'no-store' } })
}
