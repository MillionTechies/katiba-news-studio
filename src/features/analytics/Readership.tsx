import { useEffect, useMemo, useRef, useState } from 'react'
import { sessionFetch } from '../../auth/session'
import './readership.css'

type Kind = 'home' | 'news' | 'article' | 'blog' | 'event'
type Totals = Record<Kind | 'all', { reads: number; readers: number }>
type Summary = {
  days: number; since: string; until: string; totals: Totals
  daily: ({ date: string } & Record<Kind, number>)[]
  top: Record<Exclude<Kind, 'home'>, { id: number; title: string; reads: number }[]>
}

const PERIODS = [7, 30, 90] as const
const SECTIONS: [Exclude<Kind, 'home'>, string][] = [['news', 'News stories'], ['blog', 'Blog posts'], ['article', 'Articles'], ['event', 'Events']]
const number = (value: number) => value.toLocaleString()
const people = (count: number, noun: string) => `${number(count)} different ${noun}${count === 1 ? '' : 's'}`
const dayLabel = (iso: string, long = false) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, long ? { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' } : { day: 'numeric', month: 'short' })

/** Readers per day: home page visits and reads of stories, articles, blogs and events. */
function DailyChart({ daily }: { daily: Summary['daily'] }) {
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(720)
  const [hover, setHover] = useState<number | null>(null)
  useEffect(() => {
    const element = box.current
    if (!element) return
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(320, Math.round(entry.contentRect.width))))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  const height = 240, left = 44, right = 128, top = 14, bottom = 30
  const series = [
    { key: 'home', label: 'Home page visits', values: daily.map(day => day.home) },
    { key: 'reads', label: 'Content reads', values: daily.map(day => day.news + day.article + day.blog + day.event) },
  ]
  const peak = Math.max(1, ...series.flatMap(line => line.values))
  const step = peak <= 5 ? 1 : Math.pow(10, Math.floor(Math.log10(peak))) * (peak / Math.pow(10, Math.floor(Math.log10(peak))) > 5 ? 2 : 1)
  const ceiling = Math.ceil(peak / step) * step
  const ticks = Array.from({ length: Math.floor(ceiling / step) + 1 }, (_, i) => i * step).filter((_, i, all) => all.length <= 6 || i % 2 === 0)
  const plotWidth = width - left - right, plotHeight = height - top - bottom
  const x = (i: number) => left + (daily.length === 1 ? plotWidth / 2 : (i / (daily.length - 1)) * plotWidth)
  const y = (value: number) => top + plotHeight - (value / ceiling) * plotHeight
  const labelEvery = Math.ceil(daily.length / Math.max(2, Math.floor(plotWidth / 70)))
  // End labels name each line; nudge them apart when the last values are close.
  const ends = series.map(line => y(line.values[line.values.length - 1] ?? 0))
  if (Math.abs(ends[0] - ends[1]) < 16) { const mid = (ends[0] + ends[1]) / 2; const up = ends[0] <= ends[1] ? 0 : 1; ends[up] = mid - 8; ends[1 - up] = mid + 8 }

  function track(event: React.PointerEvent<SVGRectElement>) {
    const bounds = event.currentTarget.getBoundingClientRect()
    const ratio = (event.clientX - bounds.left) / bounds.width
    setHover(Math.min(daily.length - 1, Math.max(0, Math.round(ratio * (daily.length - 1)))))
  }

  return <div className="rs-chart" ref={box}>
    <ul className="rs-legend" aria-hidden="true">{series.map(line => <li key={line.key}><span className={`rs-swatch rs-${line.key}`} />{line.label}</li>)}</ul>
    <svg width={width} height={height} role="img" aria-label={`Daily home page visits and content reads, ${dayLabel(daily[0].date, true)} to ${dayLabel(daily[daily.length - 1].date, true)}. The table below lists every day.`}>
      {ticks.map(tick => <g key={tick} className="rs-grid"><line x1={left} x2={left + plotWidth} y1={y(tick)} y2={y(tick)} /><text x={left - 8} y={y(tick)} dy="0.32em" textAnchor="end">{number(tick)}</text></g>)}
      {daily.map((day, i) => (i % labelEvery === 0 && x(daily.length - 1) - x(i) >= 90) || i === daily.length - 1 ? <text key={day.date} className="rs-axis" x={x(i)} y={height - 8} textAnchor={i === 0 ? 'start' : i === daily.length - 1 ? 'end' : 'middle'}>{dayLabel(day.date)}</text> : null)}
      {series.map((line, s) => <g key={line.key} className={`rs-line rs-${line.key}`}>
        <polyline points={line.values.map((value, i) => `${x(i)},${y(value)}`).join(' ')} />
        {hover !== null && <circle cx={x(hover)} cy={y(line.values[hover])} r={4} />}
        <text className="rs-end-label" x={x(daily.length - 1) + 10} y={ends[s]} dy="0.32em">{line.label}</text>
      </g>)}
      {hover !== null && <line className="rs-crosshair" x1={x(hover)} x2={x(hover)} y1={top} y2={top + plotHeight} />}
      <rect className="rs-hit" x={left} y={top} width={plotWidth} height={plotHeight} onPointerMove={track} onPointerLeave={() => setHover(null)} />
    </svg>
    {hover !== null && <div className="rs-tooltip" style={{ left: Math.min(x(hover) + 12, width - 190), top: 30 }} role="status">
      <strong>{dayLabel(daily[hover].date, true)}</strong>
      {series.map(line => <span key={line.key}><i className={`rs-swatch rs-${line.key}`} />{line.label}<b>{number(line.values[hover])}</b></span>)}
    </div>}
  </div>
}

/** Editors' view of real readership: who visits the home page and what they read. */
export default function Readership() {
  const [days, setDays] = useState<(typeof PERIODS)[number]>(30)
  const [data, setData] = useState<Summary | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    sessionFetch(`/api/analytics/readership/?days=${days}`)
      .then(async response => {
        if (!response.ok) throw new Error(response.status === 403 ? 'Readership figures are for editors and administrators.' : 'Could not load readership. Please try again.')
        const summary = await response.json() as Summary
        if (active) { setData(summary); setError('') }
      })
      .catch(err => { if (active) setError(err instanceof Error ? err.message : 'Could not load readership.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [days])

  const tiles = useMemo(() => data ? [
    { label: 'Home page visits', value: data.totals.home.reads, note: people(data.totals.home.readers, 'visitor') },
    { label: 'Readers across the site', value: data.totals.all.readers, note: 'Different people, any page' },
    ...SECTIONS.map(([kind, label]) => ({ label: `${label} read`, value: data.totals[kind].reads, note: people(data.totals[kind].readers, 'reader') })),
  ] : [], [data])

  return <section className="rs-panel">
    <div className="rs-heading">
      <div>
        <p>Real readers only. A read counts once someone has had the page on screen for 10 seconds (3 for the home page, 5 for events), once per reader per item each day. Bots, hidden content and newsroom previews in the studio are not counted.</p></div>
      <div className="rs-periods" role="group" aria-label="Period">{PERIODS.map(period => <button key={period} type="button" aria-pressed={days === period} onClick={() => { if (period !== days) { setLoading(true); setDays(period) } }}>Last {period} days</button>)}</div>
    </div>
    {error && <p role="alert" className="rs-error">{error}</p>}
    {loading && !data ? <p role="status" className="rs-empty">Loading readership…</p> : data && <div className={loading ? 'rs-body rs-loading' : 'rs-body'} aria-busy={loading}>
      <div className="rs-tiles">{tiles.map(tile => <div key={tile.label} className="rs-tile"><span>{tile.label}</span><strong>{number(tile.value)}</strong><small>{tile.note}</small></div>)}</div>
      <div className="rs-card">
        <h3>Readers per day</h3>
        <p className="rs-sub">{dayLabel(data.since, true)} – {dayLabel(data.until, true)} · days in Nairobi time</p>
        {data.totals.home.reads + data.totals.all.reads === 0 ? <p className="rs-empty">No reads in this period yet. Counting starts once readers open the public site.</p> : <DailyChart daily={data.daily} />}
        <details className="rs-table"><summary>Show as a table</summary>
          <table><thead><tr><th scope="col">Day</th><th scope="col">Home page</th><th scope="col">News</th><th scope="col">Articles</th><th scope="col">Blogs</th><th scope="col">Events</th></tr></thead>
            <tbody>{[...data.daily].reverse().map(day => <tr key={day.date}><th scope="row">{dayLabel(day.date, true)}</th><td>{number(day.home)}</td><td>{number(day.news)}</td><td>{number(day.article)}</td><td>{number(day.blog)}</td><td>{number(day.event)}</td></tr>)}</tbody></table>
        </details>
      </div>
      <div className="rs-top">{SECTIONS.map(([kind, label]) => <div key={kind} className="rs-card">
        <h3>Most-read {label.toLowerCase()}</h3>
        {data.top[kind].length ? <ol>{data.top[kind].map(item => <li key={item.id}><span title={item.title}>{item.title}</span><b>{number(item.reads)}</b></li>)}</ol> : <p className="rs-empty">No reads yet.</p>}
      </div>)}</div>
    </div>}
  </section>
}
