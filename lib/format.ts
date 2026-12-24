// Formatting helpers. FIG is in Connecticut, so times display in Eastern
// time no matter where the server runs.

export const TZ = 'America/New_York'

const moneyFmt = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
const moneyCentsFmt = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 })

export function money(n: number | null | undefined, cents = false) {
  if (n === null || n === undefined || Number.isNaN(n)) return '—'
  return (cents ? moneyCentsFmt : moneyFmt).format(n)
}

export function compactMoney(n: number | null | undefined) {
  if (n === null || n === undefined || Number.isNaN(n)) return '—'
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 1 }).format(n)
}

/** 0.0123 → "+1.23%" */
export function pct(fraction: number | null | undefined, digits = 2, signed = true) {
  if (fraction === null || fraction === undefined || Number.isNaN(fraction)) return '—'
  const s = (fraction * 100).toFixed(digits)
  return `${signed && fraction > 0 ? '+' : ''}${s}%`
}

export function num(n: number | null | undefined, digits = 2) {
  if (n === null || n === undefined || Number.isNaN(n)) return '—'
  return n.toLocaleString('en-US', { maximumFractionDigits: digits, minimumFractionDigits: 0 })
}

/** The Eastern date of a moment, as "YYYY-MM-DD". */
export const dayET = (at: number | Date) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(at)

/** "YYYY-MM-DD" for today in Eastern time. */
export const todayET = () => dayET(new Date())

/** The regular US stock market session, 9:30 AM–4:00 PM ET on weekdays.
 *  `refresh` runs a few minutes past each end so opening and closing prices
 *  come in. Holidays count as open; pages then show the last trade time. */
export function marketHours(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: TZ, weekday: 'short', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(now)
  const get = (type: string) => parts.find(p => p.type === type)?.value ?? ''
  const weekday = get('weekday') !== 'Sat' && get('weekday') !== 'Sun'
  const minutes = Number(get('hour')) * 60 + Number(get('minute'))
  return {
    open: weekday && minutes >= 570 && minutes < 960,
    refresh: weekday && minutes >= 565 && minutes < 975,
  }
}

/** When a price was set: "2:31 PM ET" today, otherwise "Fri 4:00 PM ET".
 *  With `seconds`, "2:31:07 PM ET" (for prices that are updating live). */
export function priceTime(ms: number | null | undefined, seconds = false) {
  if (!ms) return null
  const d = new Date(ms)
  const time = d.toLocaleTimeString('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit', ...(seconds ? { second: '2-digit' } : {}) })
  return dayET(d) === todayET() ? `${time} ET` : `${d.toLocaleDateString('en-US', { timeZone: TZ, weekday: 'short' })} ${time} ET`
}

function parseDay(isoDate: string) {
  const [y, m, d] = isoDate.slice(0, 10).split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d))
}

/** Date-only values ("2026-10-25") — formatted without timezone shifts. */
export function day(isoDate: string | null | undefined, withYear = true) {
  if (!isoDate) return '—'
  return parseDay(isoDate).toLocaleDateString('en-US', {
    timeZone: 'UTC', month: 'short', day: 'numeric', ...(withYear ? { year: 'numeric' } : {}),
  })
}

/** Whether a string is a real "YYYY-MM-DD" date. */
export const isDay = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`))

/** The time between two dates: "4y 8m", "7m" or "12d". */
export function heldFor(from: string, to: string, sameDay = 'Same day') {
  const [y1, m1, d1] = from.split('-').map(Number)
  const [y2, m2, d2] = to.split('-').map(Number)
  let months = (y2 - y1) * 12 + (m2 - m1) - (d2 < d1 ? 1 : 0)
  if (months < 1) {
    const days = Math.round((parseDay(to).getTime() - parseDay(from).getTime()) / 86_400_000)
    return days <= 0 ? sameDay : `${days}d`
  }
  const years = Math.floor(months / 12)
  months %= 12
  return years ? `${years}y${months ? ` ${months}m` : ''}` : `${months}m`
}

export function weekdayDay(isoDate: string) {
  return parseDay(isoDate).toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' })
}

/** Whole days from today (ET) until a date-only value; negative = overdue. */
export function daysUntil(isoDate: string) {
  return Math.round((parseDay(isoDate).getTime() - parseDay(todayET()).getTime()) / 86_400_000)
}

export function dueLabel(isoDate: string | null) {
  if (!isoDate) return 'No due date'
  const n = daysUntil(isoDate)
  if (n < 0) return `Overdue by ${-n} day${n === -1 ? '' : 's'}`
  if (n === 0) return 'Due today'
  if (n === 1) return 'Due tomorrow'
  if (n < 7) return `Due ${weekdayDay(isoDate)}`
  return `Due ${day(isoDate, false)}`
}

/** Timestamps — shown in Eastern time. */
export function dateTime(iso: string | null | undefined) {
  if (!iso) return '—'
  return new Date(iso).toLocaleString('en-US', {
    timeZone: TZ, weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
  })
}

/** A timestamp with its year: "Dec 23, 2026, 2:31 PM ET". */
export function stamp(iso: string | null | undefined) {
  if (!iso) return '—'
  return `${new Date(iso).toLocaleString('en-US', {
    timeZone: TZ, month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit',
  })} ET`
}

export function shortDate(iso: string | null | undefined) {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString('en-US', { timeZone: TZ, month: 'short', day: 'numeric', year: 'numeric' })
}

export function relative(iso: string) {
  const diff = (Date.now() - new Date(iso).getTime()) / 1000
  if (diff < 60) return 'just now'
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`
  if (diff < 86400 * 7) return `${Math.floor(diff / 86400)}d ago`
  return shortDate(iso)
}

export function greeting() {
  const hour = Number(new Intl.DateTimeFormat('en-US', { timeZone: TZ, hour: 'numeric', hourCycle: 'h23' }).format(new Date()))
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

export function firstName(name: string) {
  return name.trim().split(/\s+/)[0] ?? name
}

/** Text split into paragraphs on its line breaks. */
export function paragraphsOf(text: string | null | undefined) {
  return (text ?? '').split(/\n+/).map(p => p.trim()).filter(Boolean)
}

export function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]?.toUpperCase()).join('') || '?'
}

/** The semester a date falls in: Spring = Jan–Jul, Fall = Aug–Dec. Worked
 *  out from the calendar so nobody has to update it each semester. */
export function termFor(isoDate: string): { name: string; starts_on: string } {
  const [y, m] = isoDate.slice(0, 10).split('-').map(Number)
  return m >= 8 ? { name: `Fall ${y}`, starts_on: `${y}-08-01` } : { name: `Spring ${y}`, starts_on: `${y}-01-01` }
}

/** The latest class year that has graduated by this date (seniors move to alumni on June 1). */
export function graduatedClass(isoDate: string) {
  const [y, m] = isoDate.slice(0, 10).split('-').map(Number)
  return m >= 6 ? y : y - 1
}

/** Graduation years a current member can pick. */
export function classYearOptions(isoDate: string) {
  const first = graduatedClass(isoDate) + 1
  return Array.from({ length: 5 }, (_, i) => first + i)
}

/** This semester and the next four ("Spring 2027"). Spring is January to July, fall August to December. */
export function upcomingTerms(isoDate: string) {
  const [year, month] = isoDate.split('-').map(Number)
  const first = year * 2 + (month >= 8 ? 1 : 0)
  return Array.from({ length: 5 }, (_, i) => `${(first + i) % 2 ? 'Fall' : 'Spring'} ${Math.floor((first + i) / 2)}`)
}

/** "2026-27" style academic year for a date-only value (year starts in August). */
export function academicYear(isoDate: string) {
  const d = parseDay(isoDate)
  const y = d.getUTCFullYear()
  const start = d.getUTCMonth() >= 7 ? y : y - 1
  return `${start}–${String(start + 1).slice(2)}`
}
