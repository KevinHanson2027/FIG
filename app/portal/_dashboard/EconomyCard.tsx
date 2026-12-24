'use client'
// Dashboard → US economy: the main numbers with the release before and the next
// one, and the history of the one you click.
import { useState } from 'react'
import { day } from '@/lib/format'
import { VIZ } from '@/lib/viz'
import type { EconomyRow } from '@/lib/economy'
import { LineChart } from '@/components/portal/charts'
import { SortHead, sorted, useSort } from '@/components/portal/sort'
import { EmptyState } from '@/components/portal/ui'

type Column = 'label' | 'latest' | 'next'
const SPANS = [{ years: 1, label: '1Y' }, { years: 5, label: '5Y' }, { years: 10, label: '10Y' }]

export function EconomyCard({ rows }: { rows: EconomyRow[] }) {
  const [picked, setPicked] = useState(rows[0]?.key)
  const [years, setYears] = useState(5)
  const { sort, toggle } = useSort<Column>()
  const shown = rows.find(r => r.key === picked) ?? rows[0]

  return (
    <section className="ui-card">
      <div className="ui-card-head"><h2>US economy</h2></div>
      {!shown ? <EmptyState title="These numbers didn’t load">Reload the page in a minute to try again.</EmptyState> : (
        <>
          <table className="ui-table explore-table economy">
            <thead>
              <tr>
                <SortHead id="label" label="Indicator" sort={sort} onSort={toggle} />
                <SortHead id="latest" label="Latest" numeric sort={sort} onSort={toggle} />
                <th className="num hide-sm">Before</th>
                <SortHead id="next" label="Next" numeric sort={sort} onSort={k => toggle(k, false)} />
              </tr>
            </thead>
            <tbody>
              {sorted(rows, sort, (r, key) => (key === 'latest' ? r.values[r.values.length - 1] : r[key])).map(r => (
                <tr key={r.key} className={`is-clickable${r.key === shown.key ? ' on' : ''}`} onClick={() => setPicked(r.key)}>
                  <td><button type="button" className="explore-pick" aria-pressed={r.key === shown.key}>{r.label}</button></td>
                  <td className="num"><strong>{r.latest.text}</strong><span className="cell-sub">{r.latest.period}</span></td>
                  <td className="num hide-sm">{r.previous ? <>{r.previous.text}<span className="cell-sub">{r.previous.period}</span></> : '—'}</td>
                  <td className="num">{r.next ? day(r.next, false) : r.every === 'day' ? 'Daily' : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <History row={shown} years={years} onYears={setYears} />
        </>
      )}
    </section>
  )
}

function History({ row, years, onYears }: { row: EconomyRow; years: number; onYears: (years: number) => void }) {
  const last = row.dates[row.dates.length - 1]
  const from = `${Number(last.slice(0, 4)) - years}${last.slice(4)}`
  const first = Math.max(0, row.dates.findIndex(d => d >= from))
  return (
    <div className="economy-chart">
      <h3>{row.label}</h3>
      <p>{row.about}</p>
      <LineChart
        label={row.label} height={200} every={row.every}
        dates={row.dates.slice(first)}
        series={[{ name: row.label, color: VIZ.series, values: row.values.slice(first) }]}
        format={v => `${v.toFixed(row.key === 'curve' || row.key === 'fed' ? 2 : 1).replace('-', '−')}%`}
        controls={
          <div className="ui-segmented" role="group" aria-label="How far back">
            {SPANS.map(s => <button key={s.years} type="button" className={s.years === years ? 'on' : ''} aria-pressed={s.years === years} onClick={() => onYears(s.years)}>{s.label}</button>)}
          </div>
        }
      />
    </div>
  )
}
