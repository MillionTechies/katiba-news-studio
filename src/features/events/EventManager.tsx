import { useCallback, useEffect, useMemo, useState } from 'react'
import { CalendarDays, Clock, Eye, EyeOff, Link2, MapPin, Pencil, Plus, Trash2 } from 'lucide-react'
import { sessionFetch } from '../../auth/session'
import './events.css'

export type KatibaEvent = {
  id: number; title: string; slug: string; description: string
  event_type: string; event_type_label: string; starts_at: string; ends_at: string | null
  venue: string; online_url: string; registration_url: string
  featured_image: string | null; featured_image_external_url: string; featured_image_url: string | null; featured_image_alt: string
  status: 'draft' | 'published'; is_active: boolean; author: number; author_name: string; can_manage?: boolean
}

const TYPES: [string, string][] = [
  ['forum', 'Forum'], ['workshop', 'Workshop'], ['webinar', 'Webinar'],
  ['conference', 'Conference'], ['community', 'Community meeting'], ['other', 'Other'],
]
const FILTERS = [['upcoming', 'Upcoming'], ['past', 'Past'], ['draft', 'Drafts'], ['hidden', 'Hidden']] as const
type Filter = typeof FILTERS[number][0]

const EMPTY = {
  title: '', description: '', event_type: 'forum', starts_at: '', ends_at: '', venue: '',
  online_url: '', registration_url: '', featured_image_external_url: '', featured_image_alt: '',
}
type Draft = typeof EMPTY

/** "2026-12-20T09:30" in the browser's time zone, as a datetime-local input expects. */
function toLocalInput(iso: string | null) {
  if (!iso) return ''
  const date = new Date(iso)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}
const finishes = (event: KatibaEvent) => new Date(event.ends_at || event.starts_at).getTime()
const when = (event: KatibaEvent) => {
  const start = new Date(event.starts_at)
  const day = start.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
  const time = (date: Date) => date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
  if (!event.ends_at) return `${day} · ${time(start)}`
  const end = new Date(event.ends_at)
  return end.toDateString() === start.toDateString()
    ? `${day} · ${time(start)} – ${time(end)}`
    : `${day} ${time(start)} – ${end.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })} ${time(end)}`
}

async function problem(response: Response) {
  try {
    const data = await response.json()
    if (typeof data === 'string') return data
    if (data.detail) return String(data.detail)
    return Object.entries(data).map(([field, messages]) => `${field.replace(/_/g, ' ')}: ${([] as unknown[]).concat(messages).join(' ')}`).join(' ')
  } catch { return `Request failed (HTTP ${response.status}).` }
}

/**
 * Events for writers and editors. Both publish directly; there is no editorial review.
 * Organisers manage their own events, and editors may manage any published event.
 */
export default function EventManager({ role }: { role: 'writer' | 'editor' }) {
  const [events, setEvents] = useState<KatibaEvent[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [filter, setFilter] = useState<Filter>('upcoming')
  const [editing, setEditing] = useState<KatibaEvent | 'new' | null>(null)
  const [form, setForm] = useState<Draft>(EMPTY)
  const [image, setImage] = useState<File | null>(null)
  const [removeImage, setRemoveImage] = useState(false)
  const [preview, setPreview] = useState('')
  // When "upcoming" is measured from: the time events were last loaded.
  const [now, setNow] = useState(() => Date.now())

  const fetchEvents = useCallback(async () => {
    const response = await sessionFetch('/api/events/')
    if (!response.ok) throw new Error('Could not load events. Check your access or sign in again.')
    const data = await response.json()
    return (Array.isArray(data) ? data : data.results || []) as KatibaEvent[]
  }, [])
  const load = useCallback(async () => { setEvents(await fetchEvents()); setNow(Date.now()) }, [fetchEvents])

  useEffect(() => {
    let active = true
    fetchEvents()
      .then(list => { if (active) { setEvents(list); setNow(Date.now()) } })
      .catch(err => { if (active) setError(err.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [fetchEvents])

  function chooseImage(file: File | null) {
    setImage(file)
    setPreview(old => { if (old) URL.revokeObjectURL(old); return file ? URL.createObjectURL(file) : '' })
  }

  const shown = useMemo(() => {
    const live = (event: KatibaEvent) => event.status === 'published' && event.is_active
    const list = events.filter(event =>
      filter === 'draft' ? event.status === 'draft'
        : filter === 'hidden' ? event.status === 'published' && !event.is_active
          : live(event) && (filter === 'upcoming' ? finishes(event) >= now : finishes(event) < now))
    return list.sort((a, b) => (filter === 'upcoming' ? 1 : -1) * (new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime()))
  }, [events, filter, now])

  function open(event: KatibaEvent | null) {
    setEditing(event || 'new'); chooseImage(null); setRemoveImage(false); setError(''); setNotice('')
    setForm(event ? {
      title: event.title, description: event.description, event_type: event.event_type,
      starts_at: toLocalInput(event.starts_at), ends_at: toLocalInput(event.ends_at), venue: event.venue,
      online_url: event.online_url, registration_url: event.registration_url,
      featured_image_external_url: event.featured_image_external_url, featured_image_alt: event.featured_image_alt,
    } : EMPTY)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  const set = (field: keyof Draft) => (event: { target: { value: string } }) => setForm(current => ({ ...current, [field]: event.target.value }))

  async function save(status: 'draft' | 'published') {
    if (!form.title.trim() || !form.description.trim() || !form.starts_at) { setError('Give the event a title, a description and a start time.'); return }
    if (!form.venue.trim() && !form.online_url.trim()) { setError('Give a venue, an online link, or both.'); return }
    const current = editing && editing !== 'new' ? editing : null
    const hasImage = image || form.featured_image_external_url.trim() || (current?.featured_image && !removeImage)
    if (hasImage && !form.featured_image_alt.trim()) { setError('Describe the image for readers who can’t see it (alt text).'); return }
    setBusy(true); setError(''); setNotice('')
    try {
      const body = new FormData()
      Object.entries(form).forEach(([key, value]) => {
        if (key === 'starts_at' || key === 'ends_at') body.append(key, value ? new Date(value).toISOString() : '')
        else body.append(key, value.trim())
      })
      body.append('status', status)
      if (image) body.append('featured_image', image)
      else if (removeImage) body.append('featured_image', '')
      const response = await sessionFetch(current ? `/api/events/${current.slug}/` : '/api/events/', { method: current ? 'PATCH' : 'POST', body })
      if (!response.ok) throw new Error(await problem(response))
      await load(); setEditing(null)
      setFilter(status === 'draft' ? 'draft' : 'upcoming')
      setNotice(status === 'draft' ? 'Draft saved. Readers can’t see it until you publish.' : current?.status === 'published' ? 'Your changes are live.' : 'Event published. Readers can see it now.')
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not save the event.') }
    finally { setBusy(false) }
  }

  async function act(event: KatibaEvent, action: 'hide' | 'show' | 'delete') {
    if (action === 'delete' && !window.confirm(`Delete “${event.title}”? This can’t be undone.`)) return
    setBusy(true); setError(''); setNotice('')
    try {
      const response = await sessionFetch(`/api/events/${event.slug}/`, action === 'delete'
        ? { method: 'DELETE' }
        : { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ is_active: action === 'show' }) })
      if (!response.ok) throw new Error(await problem(response))
      await load()
      setNotice(action === 'delete' ? 'Event deleted.' : action === 'hide' ? 'Event hidden from readers. You can show it again any time.' : 'Event is visible to readers again.')
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not update the event.') }
    finally { setBusy(false) }
  }

  const current = editing && editing !== 'new' ? editing : null
  const existingImage = current?.featured_image && !removeImage ? current.featured_image_url : ''
  const linkPreview = /^https:\/\/\S+$/i.test(form.featured_image_external_url.trim()) ? form.featured_image_external_url.trim() : ''
  const imageSrc = preview || existingImage || linkPreview

  return <section className="ev-manager">
    <div className="ev-heading">
      <div><span className="ev-eyebrow">JOIN THE CONVERSATION</span><h2>Events</h2>
        <p>{role === 'editor' ? 'Publish events and manage every published event. Changes go live straight away.' : 'Publish your forums, workshops and webinars. They go live straight away, with no review.'}</p></div>
      {!editing && <button type="button" className="ev-primary" disabled={busy} onClick={() => open(null)}><Plus size={16} aria-hidden="true" /> New event</button>}
    </div>
    {error && <p role="alert" className="ev-error">{error}</p>}
    {notice && <p role="status" className="ev-notice">{notice}</p>}

    {editing ? <div className="ev-form">
      <h3>{current ? 'Edit event' : 'New event'}</h3>
      {current?.status === 'published' && <p className="ev-hint">This event is published: saved changes go live immediately.</p>}
      <label className="ev-wide">Title<input value={form.title} maxLength={255} onChange={set('title')} placeholder="e.g. Town hall on the county budget" /></label>
      <label>Event type<select value={form.event_type} onChange={set('event_type')}>{TYPES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      <label>Venue<input value={form.venue} maxLength={255} onChange={set('venue')} placeholder="e.g. KICC, Nairobi" /></label>
      <label>Starts<input type="datetime-local" value={form.starts_at} onChange={set('starts_at')} /></label>
      <label>Ends (optional)<input type="datetime-local" value={form.ends_at} min={form.starts_at || undefined} onChange={set('ends_at')} /></label>
      <label>Online link (optional)<input type="url" inputMode="url" maxLength={500} value={form.online_url} onChange={set('online_url')} placeholder="https://meet.example.org/…" /></label>
      <label>Registration link (optional)<input type="url" inputMode="url" maxLength={500} value={form.registration_url} onChange={set('registration_url')} placeholder="https://forms.example.org/…" /></label>
      <p className="ev-hint ev-wide">Give a venue, an online link, or both for a hybrid event. Links must start with https://.</p>
      <label className="ev-wide">Description<textarea rows={7} value={form.description} maxLength={50000} onChange={set('description')} placeholder="What it’s about, who it’s for, speakers, what to bring…" /></label>
      <fieldset className="ev-wide ev-image"><legend>Featured image (optional)</legend>
        {imageSrc && <img src={imageSrc} alt={form.featured_image_alt || 'Event image preview'} />}
        <div className="ev-image-controls">
          <label>{existingImage || image ? 'Replace image' : 'Upload image'}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={event => { const file = event.target.files?.[0]; if (file) { chooseImage(file); setForm(f => ({ ...f, featured_image_external_url: '' })) } event.target.value = '' }} /></label>
          {(existingImage || image) && <button type="button" className="ev-link-button" onClick={() => { chooseImage(null); setRemoveImage(Boolean(current?.featured_image)) }}>Remove image</button>}
          {!image && !existingImage && <label>Or use an external image URL<input type="url" inputMode="url" maxLength={500} value={form.featured_image_external_url} onChange={set('featured_image_external_url')} placeholder="https://example.com/poster.jpg" /></label>}
          {imageSrc && <label>Alt text (required with an image)<input maxLength={255} value={form.featured_image_alt} onChange={set('featured_image_alt')} placeholder="Describe the image for readers who can’t see it" /></label>}
        </div>
        <small>JPEG, PNG or WebP · Up to 5 MB</small>
      </fieldset>
      <div className="ev-actions ev-wide">
        <button type="button" className="ev-secondary" disabled={busy} onClick={() => setEditing(null)}>Cancel</button>
        {current?.status !== 'published' && <button type="button" className="ev-secondary" disabled={busy} onClick={() => void save('draft')}>Save draft</button>}
        <button type="button" className="ev-primary" disabled={busy} onClick={() => void save('published')}>{busy ? 'Saving…' : current?.status === 'published' ? 'Save changes' : 'Publish event'}</button>
      </div>
    </div> : <>
      <div className="ev-tabs" role="tablist" aria-label="Event filters">{FILTERS.map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={filter === id} className={filter === id ? 'active' : ''} onClick={() => setFilter(id)}>{label}</button>)}</div>
      {loading ? <p role="status" className="ev-empty">Loading events…</p> : shown.length === 0 ? <p className="ev-empty">{filter === 'upcoming' ? 'No upcoming events. Create one to fill the Events section on the public site.' : filter === 'past' ? 'No past events.' : filter === 'draft' ? 'No drafts.' : 'No hidden events.'}</p> :
        <div className="ev-list">{shown.map(event => <article key={event.id} className={`ev-card${event.status === 'published' && !event.is_active ? ' ev-card-hidden' : ''}`}>
          {event.featured_image_url && <img src={event.featured_image_url} alt={event.featured_image_alt} />}
          <div className="ev-card-body">
            <div className="ev-badges"><span className="ev-type">{event.event_type_label}</span>{event.status === 'draft' && <span className="ev-badge">Draft</span>}{event.status === 'published' && !event.is_active && <span className="ev-badge">Hidden</span>}</div>
            <h3>{event.title}</h3>
            <p><Clock size={14} aria-hidden="true" /> {when(event)}</p>
            {event.venue && <p><MapPin size={14} aria-hidden="true" /> {event.venue}</p>}
            {event.online_url && <p><Link2 size={14} aria-hidden="true" /> Online</p>}
            <p className="ev-organiser"><CalendarDays size={14} aria-hidden="true" /> By {event.author_name}</p>
            {event.can_manage && <div className="ev-card-actions">
              <button type="button" disabled={busy} onClick={() => open(event)}><Pencil size={14} aria-hidden="true" /> Edit</button>
              {event.status === 'published' && <button type="button" disabled={busy} onClick={() => void act(event, event.is_active ? 'hide' : 'show')}>{event.is_active ? <><EyeOff size={14} aria-hidden="true" /> Hide</> : <><Eye size={14} aria-hidden="true" /> Show</>}</button>}
              <button type="button" className="ev-danger" disabled={busy} onClick={() => void act(event, 'delete')}><Trash2 size={14} aria-hidden="true" /> Delete</button>
            </div>}
          </div>
        </article>)}</div>}
    </>}
  </section>
}
