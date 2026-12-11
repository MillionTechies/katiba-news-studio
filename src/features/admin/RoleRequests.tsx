import { useEffect, useState } from 'react'
import { sessionFetch } from '../../auth/session'

type RoleRequest = { id: number; username: string; email: string; first_name: string; last_name: string; requested_role: 'Writer' | 'Editor'; reason: string; status: 'pending' | 'approved' | 'rejected'; feedback: string; submitted_at: string; reviewer_username: string | null }

/** Writers asking for editor access and editors asking to write. Approving adds the role. */
export default function RoleRequests() {
  const [items, setItems] = useState<RoleRequest[]>([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState('pending')
  const [feedback, setFeedback] = useState<Record<number, string>>({})
  const [busy, setBusy] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  useEffect(() => {
    let active = true
    void sessionFetch('/api/users/role-requests/review/').then(async response => {
      if (!response.ok) throw new Error('Could not load access requests.')
      const data = await response.json()
      if (active) setItems(data)
    }).catch(err => { if (active) setError(err.message) }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])
  async function decide(item: RoleRequest, decision: 'approved' | 'rejected') {
    setError(''); setNotice('')
    if (decision === 'rejected' && !feedback[item.id]?.trim()) { setError(`Tell ${item.username} why before declining.`); return }
    setBusy(item.id)
    try {
      const response = await sessionFetch(`/api/users/role-requests/${item.id}/decision/`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ decision, feedback: feedback[item.id] || '' }) })
      const data = await response.json()
      if (!response.ok) throw new Error(typeof data.detail === 'string' ? data.detail : Object.values(data).flat().join(' '))
      setItems(current => current.map(request => request.id === item.id ? data : request))
      setNotice(decision === 'approved' ? `${item.username} now has ${item.requested_role.toLowerCase()} access too.` : `${item.username}'s request was declined.`)
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not save the decision.') }
    finally { setBusy(null) }
  }
  const shown = items.filter(item => filter === 'all' || item.status === filter)
  return <>
    <div className="nd-heading"><div><p className="nd-eyebrow">PEOPLE & ACCESS</p><h1>Access requests</h1><p>Writers asking to edit, and editors asking to write. Approving keeps their current role and adds the new one.</p></div></div>
    <section className="nd-panel"><label>Show requests <select value={filter} onChange={e => setFilter(e.target.value)}><option value="pending">Pending</option><option value="approved">Approved</option><option value="rejected">Declined</option><option value="all">All</option></select></label></section>
    {error && <p className="nd-error" role="alert">{error}</p>}{notice && <p className="nd-notice" role="status">{notice}</p>}
    {loading ? <p role="status">Loading requests…</p> : !shown.length ? <p className="nd-empty">No {filter === 'all' ? '' : filter === 'rejected' ? 'declined' : filter} requests.</p> : shown.map(item => <article className="nd-panel" key={item.id}>
      <div className="nd-panel-heading"><h2>{[item.first_name, item.last_name].filter(Boolean).join(' ') || item.username}</h2><strong>Wants {item.requested_role.toLowerCase()} access · {item.status === 'rejected' ? 'declined' : item.status}</strong></div>
      <p>{item.username} · {item.email}</p>
      <p>Sent {new Date(item.submitted_at).toLocaleDateString('en-KE')}</p>
      {item.reason && <><h3>Reason</h3><p className="staff-application-experience">{item.reason}</p></>}
      {item.status === 'pending' ? <>
        <label htmlFor={`role-feedback-${item.id}`}>Note to {item.username} (required when declining)</label>
        <textarea id={`role-feedback-${item.id}`} className="staff-review-feedback" maxLength={2000} rows={3} value={feedback[item.id] || ''} onChange={e => setFeedback(current => ({ ...current, [item.id]: e.target.value }))} />
        <div className="nd-actions"><button className="nd-primary" disabled={busy !== null} onClick={() => void decide(item, 'approved')}>{busy === item.id ? 'Saving…' : `Give ${item.requested_role.toLowerCase()} access`}</button><button className="nd-danger" disabled={busy !== null} onClick={() => void decide(item, 'rejected')}>Decline</button></div>
      </> : <><p>Decided by {item.reviewer_username || 'administrator'}</p>{item.feedback && <p>{item.feedback}</p>}</>}
    </article>)}
  </>
}
