import { useEffect, useState } from 'react'
import { heldRoles, sessionFetch } from '../../auth/session'
import './role-request.css'

type Request = { id: number; requested_role: 'Writer' | 'Editor'; reason: string; status: 'pending' | 'approved' | 'rejected'; feedback: string; submitted_at: string }

function errorText(data: unknown, fallback: string) {
  if (data && typeof data === 'object') {
    const values = Object.values(data as Record<string, unknown>).flat()
    const text = values.filter(value => typeof value === 'string').join(' ')
    if (text) return text
  }
  return fallback
}

/**
 * Lets a writer ask for editor access, or an editor ask to write. An administrator decides;
 * once approved, the Writer | Editor switch appears in the workspace header.
 */
export function RoleRequest() {
  const roles = heldRoles()
  const wanted = roles.length !== 1 ? null : roles[0] === 'Author' ? 'Editor' : 'Writer'
  const [latest, setLatest] = useState<Request | null>(null)
  const [loading, setLoading] = useState(true)
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    if (!wanted) return
    let active = true
    void sessionFetch('/api/users/role-requests/').then(async response => {
      if (!response.ok) throw new Error('Could not check your access requests.')
      const items: Request[] = await response.json()
      if (active) setLatest(items.find(item => item.requested_role === wanted) || null)
    }).catch(err => { if (active) setError(err.message) }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [wanted])
  if (!wanted) return null

  // Not a <form>: this card sits inside other pages' forms (writer settings is one).
  async function submit() {
    setBusy(true); setError('')
    try {
      const response = await sessionFetch('/api/users/role-requests/', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ requested_role: wanted, reason }) })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(errorText(data, 'Could not send your request.'))
      setLatest(data); setOpen(false); setReason('')
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not send your request.') }
    finally { setBusy(false) }
  }

  const role = wanted.toLowerCase()
  return <section className="role-request" aria-labelledby="role-request-title">
    <h3 id="role-request-title">{wanted === 'Editor' ? 'Edit for the newsroom too' : 'Write for the newsroom too'}</h3>
    {loading ? <p role="status">Checking your access…</p> : latest?.status === 'pending' ? <p className="role-request-status">Your request for {role} access is waiting for an administrator. Sent {new Date(latest.submitted_at).toLocaleDateString('en-KE', { day: 'numeric', month: 'short', year: 'numeric' })}.</p> : latest?.status === 'approved' ? <p className="role-request-status">You have {role} access. Reload this page to see the Writer | Editor switch.</p> : <>
      {latest?.status === 'rejected' && <p className="role-request-status">Your last request was not approved{latest.feedback ? `: ${latest.feedback}` : '.'} You can ask again.</p>}
      <p>{wanted === 'Editor' ? 'Ask an administrator for editor access to review and publish stories. You keep your writer workspace and switch between the two.' : 'Ask an administrator for writer access to draft your own stories. You keep your editor workspace and switch between the two.'}</p>
      {open ? <div className="role-request-form">
        <label htmlFor="role-request-reason">Why do you need {role} access? <span>(optional)</span></label>
        <textarea id="role-request-reason" rows={3} maxLength={2000} value={reason} onChange={event => setReason(event.target.value)} />
        <div className="role-request-actions"><button type="button" className="role-request-primary" disabled={busy} onClick={() => void submit()}>{busy ? 'Sending…' : 'Send request'}</button><button type="button" disabled={busy} onClick={() => setOpen(false)}>Cancel</button></div>
      </div> : <button type="button" className="role-request-primary" onClick={() => setOpen(true)}>Request {role} access</button>}
    </>}
    {error && <p className="role-request-error" role="alert">{error}</p>}
  </section>
}
