import { useState } from 'react'
import type { FormEvent } from 'react'
import { AuthLayout, Field, FormError, PasswordField, RoleSwitch } from './AuthLayout'
import { errorText } from './errorText'
import { signInToWorkspace } from './session'

type Props = { role: 'Writer' | 'Editor' }

/** Writer / Editor sign-up: essentials only, then straight into the workspace. */
export default function StaffApplication({ role }: Props) {
  const [values, setValues] = useState({ full_name: '', email: '', username: '', password: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [created, setCreated] = useState(false)
  const login = role === 'Writer' ? '/writer/login' : '/editor/login'
  const update = (key: keyof typeof values) => (event: { target: { value: string } }) => setValues(current => ({ ...current, [key]: event.target.value }))

  async function submit(event: FormEvent) {
    event.preventDefault(); setError(''); setBusy(true)
    const [first_name, ...rest] = values.full_name.trim().split(/\s+/)
    try {
      const response = await fetch('/api/users/staff-applications/', {
        method: 'POST',
        credentials: 'omit',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ first_name, last_name: rest.join(' '), email: values.email, username: values.username, password: values.password, requested_role: role }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(errorText(data).replace(/^first name: /, 'Name: '))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create your account. Please try again.')
      setBusy(false)
      return
    }
    setCreated(true)
    try {
      window.location.replace(await signInToWorkspace(values.username, values.password, role === 'Writer' ? 'Author' : 'Editor', role))
    } catch {
      // The account exists; if signing in automatically fails, the success message links to sign-in.
      setBusy(false)
    }
  }

  return (
    <AuthLayout
      title="Create your account"
      subtitle={role === 'Writer' ? 'Write and publish stories with Katiba News.' : 'Review and publish stories for Katiba News.'}
      footer={<p>Already have an account? <a href={login}>Sign in</a></p>}
    >
      <RoleSwitch current={role} hrefs={{ Writer: '/writer/apply', Editor: '/editor/apply' }} />
      {created ? (
        <div className="auth-status" role="status">
          <strong>Your account is ready</strong>
          {busy ? 'Opening your workspace…' : <>You can <a href={login}>sign in now</a>.</>}
        </div>
      ) : (
        <form className="auth-form" onSubmit={submit}>
          <Field label="Full name" autoComplete="name" required maxLength={300} value={values.full_name} onChange={update('full_name')} />
          <Field label="Email" type="email" autoComplete="email" required value={values.email} onChange={update('email')} />
          <Field label="Username" autoComplete="username" required maxLength={150} autoCapitalize="none" spellCheck={false} value={values.username} onChange={update('username')} />
          <PasswordField label="Password" hint="At least 8 characters." autoComplete="new-password" required minLength={8} maxLength={128} value={values.password} onChange={update('password')} />
          <FormError message={error} />
          <button className="auth-submit" disabled={busy}>{busy ? 'Creating account…' : 'Create account'}</button>
        </form>
      )}
    </AuthLayout>
  )
}
