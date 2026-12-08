import { useEffect, useId, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { Check } from 'lucide-react'
import { sessionFetch } from '../../auth/session'
import './profile-form.css'

export type AuthorProfile = {
  profile_picture_url: string | null
  preferred_byline: string
  professional_title: string
  location: string
  areas_of_expertise: string[]
  languages: string[]
  biography: string
  phone_number: string
  portfolio_url: string
  editorial_standards_agreement: boolean
  onboarding_complete: boolean
}

type Draft = Omit<AuthorProfile, 'profile_picture_url' | 'onboarding_complete'>
const ENDPOINT = '/api/users/author/profile/'
const OUTSIDE_KENYA = 'Outside Kenya'

/** Choices come from the backend, the single source for these lists. */
type Options = { professional_titles: string[]; locations: string[]; beats: string[]; max_beats: number; languages: string[] }
const BIO_LIMIT = 600

const emptyDraft: Draft = {
  preferred_byline: '', professional_title: '', location: '', areas_of_expertise: [], languages: [],
  biography: '', phone_number: '', portfolio_url: '', editorial_standards_agreement: false,
}

function firstError(data: Record<string, unknown>): string {
  const labels: Record<string, string> = {
    preferred_byline: 'Byline', professional_title: 'Role', location: 'Location', areas_of_expertise: 'Beats',
    languages: 'Languages', biography: 'Bio', phone_number: 'Phone', portfolio_url: 'Portfolio link', editorial_standards_agreement: '',
  }
  for (const [field, value] of Object.entries(data)) {
    const message = Array.isArray(value) ? value.map(String).join(' ') : String(value)
    const label = labels[field]
    return label ? `${label}: ${message}` : message
  }
  return 'Could not save your profile. Please try again.'
}

/**
 * The writer profile: a few choices and an optional extra section. Used for first-time
 * setup (`onboarding`) and in both dashboards (`edit`). `onProfile` reports the profile
 * after it loads and after each save.
 */
export default function ProfileForm({ mode, header, onProfile }: { mode: 'onboarding' | 'edit'; header?: ReactNode; onProfile?: (profile: AuthorProfile) => void }) {
  const [draft, setDraft] = useState<Draft>(emptyDraft)
  const [agreedBefore, setAgreedBefore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const [reload, setReload] = useState(0)
  const [showMore, setShowMore] = useState(false)
  const [options, setOptions] = useState<Options | null>(null)
  const id = useId()

  useEffect(() => {
    let active = true
    Promise.all([sessionFetch(ENDPOINT), sessionFetch(`${ENDPOINT}options/`), sessionFetch('/api/users/me/')])
      .then(async ([profileResponse, optionsResponse, accountResponse]) => {
        if (!profileResponse.ok || !optionsResponse.ok) throw new Error('Could not load your profile.')
        const choices: Options = await optionsResponse.json()
        const profile: AuthorProfile = await profileResponse.json()
        const account = accountResponse.ok ? await accountResponse.json() : {}
        const fullName = [account.first_name, account.last_name].filter(Boolean).join(' ') || account.username || ''
        if (!active) return
        setOptions(choices)
        setDraft({
          preferred_byline: profile.preferred_byline || fullName,
          professional_title: profile.professional_title || '',
          location: profile.location || '',
          areas_of_expertise: profile.areas_of_expertise || [],
          languages: profile.languages || [],
          biography: profile.biography || '',
          phone_number: profile.phone_number || '',
          portfolio_url: profile.portfolio_url || '',
          editorial_standards_agreement: profile.editorial_standards_agreement,
        })
        setAgreedBefore(profile.editorial_standards_agreement)
        onProfile?.(profile)
        setShowMore(mode === 'edit' && Boolean(profile.languages?.length || profile.biography || profile.phone_number || profile.portfolio_url))
        setLoadError('')
      })
      .catch(err => { if (active) setLoadError(err instanceof Error ? err.message : 'Could not load your profile.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [reload, mode]) // eslint-disable-line react-hooks/exhaustive-deps -- onProfile is a notification, not an input

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => { setDraft(current => ({ ...current, [key]: value })); setError(''); setSaved(false) }
  const toggle = (key: 'areas_of_expertise' | 'languages', item: string) => {
    setDraft(current => {
      const chosen = current[key]
      if (chosen.includes(item)) return { ...current, [key]: chosen.filter(value => value !== item) }
      if (key === 'areas_of_expertise' && options && chosen.length >= options.max_beats) return current
      return { ...current, [key]: [...chosen, item] }
    })
    setError(''); setSaved(false)
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!draft.areas_of_expertise.length) { setError('Beats: Pick at least one.'); return }
    setSaving(true); setError(''); setSaved(false)
    try {
      const response = await sessionFetch(ENDPOINT, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(draft) })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(firstError(data))
      if (mode === 'onboarding') { window.location.assign('/author/dashboard'); return }
      setAgreedBefore(true)
      setSaved(true)
      onProfile?.(data.profile)
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not save your profile.') }
    finally { setSaving(false) }
  }

  if (loading) return <p className="pf-state" role="status">Loading your profile…</p>
  if (loadError || !options) return <div className="pf-state" role="alert"><p>{loadError || 'Could not load your profile.'}</p><button type="button" className="pf-secondary" onClick={() => { setLoading(true); setReload(n => n + 1) }}>Try again</button></div>

  return (
    <form className={`pf pf-${mode}`} onSubmit={submit}>
      {header}

      <div className="pf-grid">
        <div className="pf-field pf-wide">
          <label htmlFor={`${id}-byline`}>Byline</label>
          <input id={`${id}-byline`} required maxLength={120} value={draft.preferred_byline} onChange={e => set('preferred_byline', e.target.value)} />
          <small>The name printed on your stories.</small>
        </div>
        <div className="pf-field">
          <label htmlFor={`${id}-title`}>Role</label>
          <select id={`${id}-title`} required value={draft.professional_title} onChange={e => set('professional_title', e.target.value)}>
            <option value="" disabled>Choose your role</option>
            {options.professional_titles.map(title => <option key={title}>{title}</option>)}
          </select>
        </div>
        <div className="pf-field">
          <label htmlFor={`${id}-location`}>Based in</label>
          <select id={`${id}-location`} required value={draft.location} onChange={e => set('location', e.target.value)}>
            <option value="" disabled>Choose a county</option>
            <optgroup label="Kenya">{options.locations.filter(place => place !== OUTSIDE_KENYA).map(county => <option key={county}>{county}</option>)}</optgroup>
            {options.locations.includes(OUTSIDE_KENYA) && <option>{OUTSIDE_KENYA}</option>}
          </select>
        </div>
      </div>

      <fieldset className="pf-chips-field">
        <legend>What do you cover? <span>{draft.areas_of_expertise.length} of {options.max_beats}</span></legend>
        <div className="pf-chips">
          {options.beats.map(beat => {
            const on = draft.areas_of_expertise.includes(beat)
            return <button type="button" key={beat} className="pf-chip" aria-pressed={on} disabled={!on && draft.areas_of_expertise.length >= options.max_beats} onClick={() => toggle('areas_of_expertise', beat)}>{on && <Check size={14} aria-hidden="true" />}{beat}</button>
          })}
        </div>
      </fieldset>

      <details className="pf-more" open={showMore} onToggle={e => setShowMore(e.currentTarget.open)}>
        <summary>More about you <span>Optional</span></summary>
        <div className="pf-more-body">
        <fieldset className="pf-chips-field">
          <legend>Languages you write in</legend>
          <div className="pf-chips">
            {options.languages.map(language => {
              const on = draft.languages.includes(language)
              return <button type="button" key={language} className="pf-chip" aria-pressed={on} onClick={() => toggle('languages', language)}>{on && <Check size={14} aria-hidden="true" />}{language}</button>
            })}
          </div>
        </fieldset>
        <div className="pf-field">
          <label htmlFor={`${id}-bio`}>Short bio</label>
          <textarea id={`${id}-bio`} rows={3} maxLength={BIO_LIMIT} placeholder="A line or two about your reporting." value={draft.biography} onChange={e => set('biography', e.target.value)} />
          <small>{draft.biography.length} / {BIO_LIMIT}</small>
        </div>
        <div className="pf-grid">
          <div className="pf-field">
            <label htmlFor={`${id}-phone`}>Phone</label>
            <input id={`${id}-phone`} type="tel" autoComplete="tel" placeholder="+254 7XX XXX XXX" value={draft.phone_number} onChange={e => set('phone_number', e.target.value)} />
            <small>Only editors see this.</small>
          </div>
          <div className="pf-field">
            <label htmlFor={`${id}-portfolio`}>Portfolio link</label>
            <input id={`${id}-portfolio`} inputMode="url" autoComplete="url" placeholder="yourwebsite.com" value={draft.portfolio_url} onChange={e => set('portfolio_url', e.target.value)} />
          </div>
        </div>
        </div>
      </details>

      {!agreedBefore && (
        <label className="pf-agree">
          <input type="checkbox" required checked={draft.editorial_standards_agreement} onChange={e => set('editorial_standards_agreement', e.target.checked)} />
          <span>I'll follow Katiba News standards for accuracy and fact-checking.</span>
        </label>
      )}

      {error && <p className="pf-error" role="alert">{error}</p>}
      {saved && <p className="pf-saved" role="status"><Check size={16} aria-hidden="true" /> Profile saved</p>}

      <div className="pf-actions">
        <button className="pf-primary" disabled={saving}>{saving ? 'Saving…' : mode === 'onboarding' ? 'Continue to dashboard' : 'Save profile'}</button>
      </div>
    </form>
  )
}
