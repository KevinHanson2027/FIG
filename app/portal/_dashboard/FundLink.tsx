'use client'
import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { money } from '@/lib/format'
import { Tick, usePortfolio } from '@/components/portal/LivePortfolio'
import { Signed } from '@/components/portal/SnapshotCard'

/** The fund's value and today's move, live, as a button that opens Portfolio. */
export function FundLink() {
  const portfolio = usePortfolio()
  return (
    <Link href="/portal/portfolio" className="ui-btn ui-btn-secondary fund-link">
      <span>FIG portfolio</span>
      <strong><Tick value={portfolio.total} step={1}>{money(portfolio.total)}</Tick></strong>
      {portfolio.dayChangePct !== null && <Signed v={portfolio.dayChangePct} />}
      <ChevronRight size={16} aria-hidden />
    </Link>
  )
}
