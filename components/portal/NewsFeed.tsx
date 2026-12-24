'use client'
// Headlines you can filter by topic (or by stock) and search. Used on the
// Dashboard, in the Sector Workspace and on Portfolio → Overview.
import { useState } from 'react'
import { Newspaper } from 'lucide-react'
import type { TaggedNews } from '@/lib/news'
import { SearchBox, finds } from './SearchBox'
import { TimeAgo } from './TimeAgo'
import { EmptyState } from './ui'

export type NewsTopicOption = { id: string; label: string }

export function NewsFeed({ title, items, topics, first = 7, empty = 'No recent headlines' }: {
  title: string
  items: TaggedNews[]
  /** The filter buttons, matched against each story's tags. */
  topics: NewsTopicOption[]
  /** Stories shown before "Show more". */
  first?: number
  empty?: string
}) {
  const [topic, setTopic] = useState('')
  const [query, setQuery] = useState('')
  const [count, setCount] = useState(first)
  const options = topics.filter(t => items.some(n => n.tags.includes(t.id)))
  const on = options.some(t => t.id === topic) ? topic : ''
  const found = items.filter(n => (!on || n.tags.includes(on)) && finds(query, `${n.title} ${n.symbol ?? ''} ${n.source}`))
  const pick = (id: string) => { setTopic(id); setCount(first) }

  return (
    <section className="ui-card">
      <div className="ui-card-head">
        <h2>{title}</h2>
        {items.length > 0 && <SearchBox value={query} onChange={q => { setQuery(q); setCount(first) }} label={`Search ${title.toLowerCase()}`} placeholder="Search headlines" />}
      </div>
      {options.length > 1 && (
        <div className="ui-chips card-chips" role="group" aria-label="Filter headlines">
          <button type="button" className={`ui-chip${on ? '' : ' on'}`} aria-pressed={!on} onClick={() => pick('')}>All</button>
          {options.map(t => (
            <button key={t.id} type="button" className={`ui-chip${on === t.id ? ' on' : ''}`} aria-pressed={on === t.id} onClick={() => pick(t.id)}>{t.label}</button>
          ))}
        </div>
      )}
      {found.length === 0 ? (
        <EmptyState icon={<Newspaper size={20} />} title={items.length === 0 ? empty : 'No headlines match'}
          action={items.length > 0 ? <button type="button" className="ui-btn ui-btn-secondary" onClick={() => { setQuery(''); pick('') }}>Show all headlines</button> : undefined} />
      ) : (
        <ul className="ui-list card-list">
          {found.slice(0, count).map(n => (
            <li key={n.link}>
              <a className="ui-list-item" href={n.link} target="_blank" rel="noopener noreferrer">
                <div className="ui-list-main">
                  <div className="ui-list-title ui-clamp-2">{n.title}</div>
                  <div className="ui-list-sub">
                    {n.symbol && <><strong className="news-symbol">{n.symbol}</strong> · </>}
                    {n.source}{n.publishedAt && <> · <TimeAgo iso={n.publishedAt} /></>}
                  </div>
                </div>
              </a>
            </li>
          ))}
        </ul>
      )}
      {found.length > count && (
        <div className="ui-card-foot"><button type="button" className="ui-btn ui-btn-secondary ui-btn-sm" onClick={() => setCount(c => c + 10)}>Show more</button></div>
      )}
    </section>
  )
}
