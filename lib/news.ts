import 'server-only'
// Market news for the Dashboard, from free public feeds: CNBC, MarketWatch and
// the Federal Reserve. The general feeds also carry lifestyle stories and
// advice columns, so from those only headlines about markets, the economy,
// the Fed or earnings are kept.
import { readFeed, type NewsItem } from '@/lib/market'

export type NewsTopic = 'markets' | 'economy' | 'fed' | 'earnings'
/** `tags` are what the filter buttons above a news list match. */
export type TaggedNews = NewsItem & { tags: string[] }

const cnbc = (id: string) => `https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=${id}`
const yahoo = (symbol: string) => `https://feeds.finance.yahoo.com/rss/2.0/headline?s=${encodeURIComponent(symbol)}&region=US&lang=en-US`
/** With `source`, only that publisher's own stories: Yahoo's feeds also link to sites with paywalls and stock tips. */
const FEEDS: { url: string; topic?: NewsTopic; source?: string }[] = [
  { url: cnbc('10000664'), topic: 'markets' },   // Finance
  { url: cnbc('20910258'), topic: 'economy' },   // Economy
  { url: cnbc('15839135'), topic: 'earnings' },  // Earnings
  { url: 'https://www.federalreserve.gov/feeds/press_monetary.xml', topic: 'fed' },
  { url: cnbc('100003114') },                    // Top news
  { url: cnbc('10001147') },                     // Business
  { url: 'https://feeds.content.dowjones.io/public/rss/mw_bulletins' },
  { url: 'https://feeds.content.dowjones.io/public/rss/mw_topstories' },
  { url: yahoo('^GSPC'), source: 'Yahoo Finance' },
  { url: yahoo('^DJI'), source: 'Yahoo Finance' },
]

const TOPICS: [NewsTopic, RegExp][] = [
  ['fed', /\bthe Fed\b|\bFed(?:'s|’s)?\b(?! ?Ex)|Federal Reserve|\bFOMC\b|central bank|rate (?:cut|hike|increase|decision)s?|interest rates?/],
  ['economy', /\binflation\b|\bCPI\b|\bPCE\b|\bPPI\b|\bGDP\b|\bjobs report\b|\bpayrolls?\b|\bunemployment\b|\bjobless\b|\blabor market\b|\bretail sales\b|\bconsumer (?:confidence|sentiment|spending|prices?)\b|\btariffs?\b|\brecession\b|\beconom(?:y|ic|ists?)\b|\bhome (?:sales|prices)\b|\bhousing (?:starts|market)\b|\bmortgage rates?\b|\bmanufacturing\b|\btrade deficit\b/i],
  ['earnings', /\bearnings\b|\bquarterly (?:results|profit|loss|sales|revenue)\b|\b(?:profit|revenue)s? (?:beat|miss|top|rise|fall|jump|drop|surge|warning)\w*\b|\bguidance\b|\bbeats? (?:estimates|expectations)\b/i],
  ['markets', /\bstocks?\b|\bS&P\b|\bNasdaq\b|\bDow\b|\bWall Street\b|\b(?:stock|bond|bull|bear) markets?\b|\bmarkets\b|\bfutures\b|\bTreasur(?:y|ies)\b|\byields?\b|\bbonds?\b|\boil\b|\bcrude\b|\bgold\b|\bdollar\b|\bbitcoin\b|\bshares\b|\brally\b|\bsell-?off\b|\binvestors?\b|\bIPO\b/i],
]
/** Advice letters, shopping and paid stories, whatever words they use. */
const SKIP = /^["“‘'][^"”]*\b(?:I|I’m|I'm|my|me|we|our)\b|\bmy (?:husband|wife|mother|father|mom|dad|son|daughter|sister|brother|parents|boss|ex)\b|\bI(?:'|’)m \d\d\b|\bCNBC Select\b|\bbest (?:credit cards?|savings accounts?|mattress)/i
const SKIP_LINK = /cnbc\.com\/(?:select|pro|investingclub)\/|\/picks\//i

const DAY = 86_400_000

/** The latest headlines, newest first, tagged by topic. */
export async function getMarketNews(limit = 60): Promise<TaggedNews[]> {
  const feeds = await Promise.all(FEEDS.map(f => readFeed(f.url, 5)))
  const seen = new Map<string, TaggedNews>()
  feeds.forEach((items, i) => {
    const { topic, source } = FEEDS[i]
    for (const n of items) {
      if (source && n.source !== source) continue
      const age = n.publishedAt ? Date.now() - Date.parse(n.publishedAt) : Infinity
      // The Fed only publishes every few weeks; everything else goes stale in days.
      if (age > (topic === 'fed' ? 45 : 5) * DAY || SKIP.test(n.title) || SKIP_LINK.test(n.link)) continue
      const tags = new Set<string>(TOPICS.filter(([, re]) => re.test(n.title)).map(([t]) => t))
      if (topic) tags.add(topic)
      if (tags.size === 0) continue
      const key = n.title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
      const same = seen.get(key)
      if (same) for (const t of tags) { if (!same.tags.includes(t)) same.tags.push(t) }
      else seen.set(key, { ...n, summary: null, tags: [...tags] })
    }
  })
  return [...seen.values()].sort((a, b) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? '')).slice(0, limit)
}
