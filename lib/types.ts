// Row shapes for the Supabase tables (see supabase/schema.sql).
import type { PurchaseBook } from '@/lib/purchases'

export type Role =
  | 'admin'
  | 'portfolio_manager'
  | 'marketing'
  | 'ppg_member'
  | 'ppg_manager'
  | 'recruiting'
  | 'donor_relations'

export type RoleGrant = { role: Role; sector: string | null }

export type MemberStatus = 'pending' | 'active' | 'alumni'

export type Member = {
  id: string
  user_id: string | null
  name: string
  title: string | null
  sector: string
  email: string | null
  linkedin_url: string | null
  bio: string | null
  headshot_url: string | null
  status: MemberStatus
  is_public: boolean
  class_year: number | null
  sort_order: number
  onboarded_at: string | null
  created_at: string
  updated_at: string
}

export type MemberRoleRow = RoleGrant & {
  id: string
  member_id: string
  granted_by: string | null
  created_at: string
}

export type MemberInternal = {
  member_id: string
  abroad_term: string | null
  leadership_interest: boolean
  leadership_note: string | null
  notes: string | null
  updated_at: string
}

export type SectorKind = 'investment' | 'leadership' | 'operations'

export type Sector = {
  name: string
  slug: string
  kind: SectorKind
  benchmark: string | null
  sort_order: number
  is_active: boolean
}

export type RequestStatus = 'pending' | 'approved' | 'denied' | 'cancelled'

export type RoleRequest = {
  id: string
  member_id: string
  role: Exclude<Role, 'admin'>
  sector: string | null
  note: string | null
  status: RequestStatus
  reviewed_by: string | null
  reviewed_at: string | null
  review_note: string | null
  created_at: string
}

export type ProfileFields = Partial<Pick<Member, 'name' | 'bio' | 'headshot_url' | 'linkedin_url' | 'sector'>>

export type ProfileChange = {
  id: string
  member_id: string
  changes: ProfileFields
  status: RequestStatus
  reviewed_by: string | null
  reviewed_at: string | null
  review_note: string | null
  created_at: string
}

export type TaskKind =
  | 'earnings_report'
  | 'one_pager'
  | 'stock_pitch'
  | 'research'
  | 'presentation'
  | 'ppg_report'
  | 'other'

export type TaskStatus = 'todo' | 'in_progress' | 'submitted' | 'done'
export type TaskTeam = 'sector' | 'ppg' | 'general'

export type Task = {
  id: string
  title: string
  description: string | null
  kind: TaskKind
  team: TaskTeam
  sector: string | null
  ticker: string | null
  batch_id: string | null
  assigned_to: string
  assigned_by: string | null
  due_date: string | null
  status: TaskStatus
  submission_url: string | null
  feedback: string | null
  submitted_at: string | null
  completed_at: string | null
  created_at: string
  updated_at: string
}

export type MeetingKind = 'general' | 'sector' | 'ppg' | 'event'

export type Meeting = {
  id: string
  title: string
  meeting_date: string
  kind: MeetingKind
  sector: string | null
  checkin_code: string | null
  checkin_open: boolean
  created_by: string | null
  created_at: string
}

export type AttendanceStatus = 'present' | 'late' | 'excused' | 'absent'

export type Attendance = {
  meeting_id: string
  member_id: string
  status: AttendanceStatus
  note: string | null
  recorded_by: string | null
  recorded_at: string
}

export type AssetType = 'equity' | 'etf' | 'bond' | 'fund' | 'other'

export type Holding = {
  id: string
  ticker: string | null
  name: string
  sector: string | null
  asset_type: AssetType
  /** Shares, or face amount for bonds. */
  shares: number
  /** Average cost per share, or per $100 of face for bonds. */
  cost_basis: number | null
  /** Market value for positions without a live price (bonds). */
  manual_value: number | null
  cusip: string | null
  /** Bonds: annual coupon in percent (4.0 = 4%). */
  coupon: number | null
  maturity_on: string | null
  purchased_on: string | null
  thesis_url: string | null
  notes: string | null
  is_active: boolean
  sold_on: string | null
  updated_by: string | null
  created_at: string
  updated_at: string
}

/** What the public website may know about a holding (public_holdings in schema.sql). */
export type PublicHolding = Pick<Holding, 'ticker' | 'name' | 'sector' | 'asset_type'>

/** Something FIG bought and has sold: one row per purchase date and sale date. */
export type ClosedTrade = {
  id: string
  /** As Fidelity lists it: a ticker, or a CUSIP for bonds and stocks that no longer trade. */
  symbol: string
  name: string
  asset_type: AssetType
  acquired_on: string | null
  sold_on: string
  /** Shares, or face amount for bonds. Null when Fidelity doesn't show it. */
  shares: number | null
  cost: number | null
  proceeds: number
  updated_at: string
}

export type Snapshot = {
  snapshot_date: string
  total_value: number
  /** SPY's price that day. */
  benchmark_close: number | null
}

export type ReportKind = 'monthly' | 'quarterly' | 'annual' | 'newsletter' | 'other'

export type Report = {
  id: string
  title: string
  kind: ReportKind
  period_date: string | null
  file_url: string
  summary: string | null
  is_published: boolean
  created_by: string | null
  created_at: string
  updated_at: string
}

/** Where a member or alum went (public Placements page). */
export type Placement = {
  id: string
  /** Set when a member keeps their own entry; name and class follow their profile. */
  member_id: string | null
  name: string
  class_year: number
  role: string
  company: string
  /** The company's website, when lib/companies.ts doesn't know it. */
  company_url: string | null
  /** These three come from the linked profile unless an editor typed one here. */
  fig_title: string | null
  linkedin_url: string | null
  headshot_url: string | null
  sort_order: number
  created_at: string
  updated_at: string
}

/** One card on the Placements page, with the profile's details filled in
 *  (the database's public_placements function). */
export type PublicPlacement = Pick<Placement, 'id' | 'name' | 'class_year' | 'role' | 'company' | 'company_url' | 'linkedin_url' | 'headshot_url' | 'sort_order'> & {
  /** Their FIG title, such as "Former Co-President". */
  title: string | null
}

export type FeedbackKind = 'bug' | 'change' | 'idea'

export type SiteFeedback = {
  id: string
  member_id: string | null
  kind: FeedbackKind
  message: string
  page: string | null
  status: 'open' | 'done'
  created_at: string
}

export type Audience = 'all' | 'sector' | 'ppg' | 'pm'

export type Resource = {
  id: string
  title: string
  description: string | null
  file_url: string | null
  file_type: string | null
  storage_path: string | null
  audience: Audience
  sector: string | null
  uploaded_by: string | null
  created_at: string
}

export type Announcement = {
  id: string
  title: string
  body: string
  audience: Audience
  sector: string | null
  pinned: boolean
  created_by: string | null
  created_at: string
}

export type CandidateStage =
  | 'interested'
  | 'invited'
  | 'applied'
  | 'interviewing'
  | 'offered'
  | 'accepted'
  | 'rejected'
  | 'withdrawn'

export type CandidateSource = 'interest_form' | 'referral' | 'application' | 'event' | 'other'

export type Candidate = {
  id: string
  name: string
  email: string
  class_year: number | null
  major: string | null
  source: CandidateSource
  referred_by: string | null
  referral_note: string | null
  sector_interest: string | null
  stage: CandidateStage
  application: Record<string, string> | null
  resume_path: string | null
  resume_url: string | null
  linkedin_url: string | null
  notes: string | null
  member_id: string | null
  cycle: string
  applied_at: string | null
  created_at: string
  updated_at: string
}

export type InterviewStatus = 'scheduled' | 'completed' | 'no_show' | 'cancelled'
export type Recommendation = 'strong_yes' | 'yes' | 'maybe' | 'no'

export type Interview = {
  id: string
  candidate_id: string
  interviewer_id: string
  scheduled_at: string | null
  location: string | null
  status: InterviewStatus
  rating: number | null
  recommendation: Recommendation | null
  feedback: string | null
  created_by: string | null
  created_at: string
  updated_at: string
}

export type Donation = {
  id: string
  direction: 'in' | 'out'
  party: string
  amount: number
  txn_date: string
  method: string | null
  designation: string | null
  ein: string | null
  acknowledged_on: string | null
  notes: string | null
  recorded_by: string | null
  created_at: string
  updated_at: string
}

export type ActivityEntry = {
  id: number
  actor_id: string | null
  action: string
  table_name: string
  record_id: string | null
  label: string | null
  data: Record<string, unknown> | null
  created_at: string
}

export type Quote = {
  symbol: string
  name: string | null
  price: number | null
  previousClose: number | null
  change: number | null
  changePct: number | null
  high52: number | null
  low52: number | null
  /** When the price was set (ms since epoch), from Yahoo's regularMarketTime. */
  time: number | null
}

// settings table values
export type TermSettings = { name: string; starts_on: string }
export type RecruitingSettings = {
  cycle: string
  applications_open: boolean
  deadline: string | null
  intro: string
  form_url: string // external application form; blank = the built-in /apply form
}
/** The last Fidelity positions file imported (Portfolio → Update from Fidelity). */
export type FidelitySync = {
  as_of: string | null
  label: string | null
  imported_at: string
  imported_by: string | null
  /** Fidelity's last price per ticker in that file. Used only if a live quote is unavailable. */
  prices?: Record<string, number>
}
/** A date added by hand to Dashboard → Calendar (an IPO, a speaker, a deadline). */
export type CalendarNote = { id: string; date: string; title: string }
export type PortfolioSettings = {
  cash: number
  risk_free_rate: number
  benchmark: string
  fidelity?: FidelitySync | null
  /** Fund value at the end of last year, until the daily snapshots cover a full year. */
  year_start?: { year: number; value: number } | null
  /** Hand-added calendar dates, and extra tickers whose earnings the club follows. */
  events?: CalendarNote[]
  watch?: string[]
  /** Each purchase behind the current holdings, from Fidelity's activity history. */
  purchases?: PurchaseBook
  /** Fidelity's own returns, which the performance chart follows. */
  returns?: FundReturns
}
/** Returns as fractions: each month's ("2026-11"), and Fidelity's cumulative ones (1M, YTD, 10Y…) up to `through`. */
export type FundReturns = {
  months?: Record<string, number>
  periods?: { through: string; values: Record<string, number> }
}
export type DonationSettings = {
  rate: number
  fy_start_month: number
  asset_bases: Record<string, number>
}
export type SignupSettings = { open: boolean; domains: string[] }
export type SettingsMap = {
  term: TermSettings
  recruiting: RecruitingSettings
  portfolio: PortfolioSettings
  donations: DonationSettings
  signup: SignupSettings
}
