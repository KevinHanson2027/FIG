import { redirect } from 'next/navigation'

// Portfolio Reporting is no longer its own page: published reports are
// listed at the bottom of Holdings. Old links land there.
export default function PortfolioReportingPage() {
  redirect('/holdings#reports')
}
