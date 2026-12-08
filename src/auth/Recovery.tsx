import { useState } from 'react'
import type { FormEvent } from 'react'
import { AuthLayout, Field, FormError, PasswordField } from './AuthLayout'
import { errorText } from './errorText'
export default function Recovery() {
  const params = new URLSearchParams(window.location.search)
  const uid = params.get('uid'), token = params.get('token')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError(''); setMessage('')
    try {
      const response = await fetch(uid && token ? '/api/users/password-reset/confirm/' : '/api/users/password-reset/', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(uid && token ? { uid, token, password } : { email }) })
      const result = await response.json()
      if (!response.ok) throw new Error(errorText(result))
      setMessage(result.detail); setPassword('')
    } catch (err) { setError(err instanceof Error ? err.message : 'Request failed.') }
    finally { setBusy(false) }
  }
  const choosing = Boolean(uid && token)
  const next = params.get('next') || ''
  const back = ['/writer/login', '/editor/login', '/administration/login'].includes(next) ? next : '/workspace'
  return (
    <AuthLayout
      title={choosing ? 'Choose a new password' : 'Reset your password'}
      subtitle={choosing ? undefined : "Enter your account email and we'll send you a reset link."}
      footer={<p><a href={back}>Back to sign in</a></p>}
    >
      {message ? <div className="auth-status" role="status">{message}</div> : (
        <form className="auth-form" onSubmit={submit}>
          {choosing
            ? <PasswordField label="New password" hint="At least 8 characters." required minLength={8} autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} />
            : <Field label="Email" type="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} />}
          <FormError message={error} />
          <button className="auth-submit" disabled={busy}>{busy ? 'Sending…' : choosing ? 'Update password' : 'Send reset link'}</button>
        </form>
      )}
    </AuthLayout>
  )
}
