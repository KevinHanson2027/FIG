import { SITE_NAME } from '@/lib/companies'
import { getCompanyWebsite } from '@/lib/market'

// The logo of a company that has no file in public/logos: the icon of its own
// website, from Google's icon service. Asked for by ticker (a new stock, whose
// website Yahoo knows) or by website, e.g. /api/logo/blackstone.com (a company
// on the Placements page). Public data, and Vercel's edge keeps each answer for
// a month, so a logo is looked up about once.
const MONTH = 30 * 86_400
const IMAGE = /^image\/(png|jpeg|gif|webp|x-icon|vnd\.microsoft\.icon)\b/i
const MAX_BYTES = 300_000

/** Asked again after an hour, in case the source was only busy. */
const none = () => new Response(null, { status: 404, headers: { 'Cache-Control': 'public, max-age=600, s-maxage=3600' } })

export async function GET(_request: Request, { params }: { params: { ticker: string } }) {
  const asked = params.ticker
  const site = SITE_NAME.test(asked) ? `https://${asked.toLowerCase()}`
    : /^[A-Z]{1,6}(-[A-Z]{1,2})?$/i.test(asked) ? await getCompanyWebsite(asked.toUpperCase())
    : null
  if (!site) return none()
  const icon = `https://t3.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&size=128&url=${encodeURIComponent(site)}`
  try {
    const res = await fetch(icon, { cache: 'no-store', signal: AbortSignal.timeout(8000) })
    const type = res.headers.get('content-type') ?? ''
    if (!res.ok || !IMAGE.test(type)) return none()
    const image = await res.arrayBuffer()
    if (image.byteLength === 0 || image.byteLength > MAX_BYTES) return none()
    return new Response(image, { headers: { 'Content-Type': type, 'Cache-Control': `public, max-age=86400, s-maxage=${MONTH}` } })
  } catch {
    return none()
  }
}
