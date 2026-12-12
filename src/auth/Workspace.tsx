import { useEffect, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { ArrowRight } from 'lucide-react'
import { AuthLayout, Field, FormError, PasswordField, RoleSwitch } from './AuthLayout'
import { actAs, sessionFetch, saveSession, signInToWorkspace } from './session'
import type { WorkspaceAccount } from './session'
import '../features/news/pages/editor-entry.css'

type StaffRole = 'Author' | 'Editor' | 'Administrator'
const staffLoginPath = (role: WorkspaceAccount['role']) => role === 'Administrator' ? '/administration/login' : role === 'Editor' ? '/editor/login' : '/writer/login'
const roleLabel = { Author: 'Writer', Editor: 'Editor', Administrator: 'Administrator' }

export function StaffEntry() {
  return (
    <AuthLayout title="Welcome back" subtitle="Choose your workspace to sign in." footer={<p>New here? <a href="/writer/apply">Create an account</a></p>}>
      <nav className="auth-choices" aria-label="Staff sign in">
        <a className="auth-choice" href="/writer/login"><strong>Writer <ArrowRight size={18} aria-hidden="true" /></strong><span>Write and manage your stories.</span></a>
        <a className="auth-choice" href="/editor/login"><strong>Editor <ArrowRight size={18} aria-hidden="true" /></strong><span>Review and publish submissions.</span></a>
      </nav>
    </AuthLayout>
  )
}

export default function Workspace({ role }: { role: StaffRole }) {
  const label = roleLabel[role]
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [checking, setChecking] = useState(true)
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    if (!sessionStorage.getItem('katibaUserSession')) {
      queueMicrotask(() => { if (active) setChecking(false) })
    } else {
      // Already signed in with an account that holds this role: open its workspace.
      if (role !== 'Administrator') actAs(role)
      void sessionFetch('/api/users/me/').then(async response => {
        if (!response.ok) return
        const account: WorkspaceAccount = await response.json()
        if (active && account.role === role && account.workspace_url) window.location.replace(account.workspace_url)
      }).catch(() => { /* The form remains available when the session cannot be restored. */ })
        .finally(() => { if (active) setChecking(false) })
    }
    return () => { active = false }
  }, [role])
  async function signIn(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError('')
    try {
      const destination = await signInToWorkspace(username, password, role, label)
      setPassword('')
      window.location.replace(destination)
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not sign in.') }
    finally { setBusy(false) }
  }
  const staff = role !== 'Administrator'
  return (
    <AuthLayout
      title={staff ? 'Welcome back' : 'Administrator sign in'}
      subtitle={staff ? 'Sign in to your newsroom workspace.' : 'Manage writer and editor accounts.'}
      footer={staff ? <p>New here? <a href={role === 'Author' ? '/writer/apply' : '/editor/apply'}>Create an account</a></p> : undefined}
    >
      {staff && <RoleSwitch current={label as 'Writer' | 'Editor'} hrefs={{ Writer: '/writer/login', Editor: '/editor/login' }} />}
      {checking ? <p className="auth-status" role="status">Checking your session…</p> : (
        <form className="auth-form" onSubmit={signIn}>
          <Field label="Username" autoComplete="username" required autoCapitalize="none" spellCheck={false} value={username} onChange={e => setUsername(e.target.value)} />
          <PasswordField label="Password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} />
          <div className="auth-inline"><a href={`/reset-password?next=${staffLoginPath(role)}`}>Forgot password?</a></div>
          <FormError message={error} />
          <button className="auth-submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        </form>
      )}
    </AuthLayout>
  )
}

/** Check current server permissions before mounting a staff dashboard. */
export function WorkspaceGate({ role, children }: { role: WorkspaceAccount['role']; children: ReactNode }) {
  const [ready, setReady] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    // The address decides the role: opening the other workspace's page acts in that role.
    if (role === 'Author' || role === 'Editor') actAs(role)
    void sessionFetch('/api/users/me/').then(async response => {
      if (response.status === 401) { if (active) window.location.replace(staffLoginPath(role)); return }
      if (!response.ok) throw new Error('Could not check workspace access.')
      const account: WorkspaceAccount = await response.json()
      if (!active) return
      if (account.role !== role || !account.workspace_url) {
        window.location.replace(account.workspace_url || '/workspace')
        return
      }
      // An administrator-created writer completes onboarding before using publishing tools.
      if (account.workspace_url === '/author/complete-profile' && window.location.pathname !== '/author/complete-profile') {
        window.location.replace(account.workspace_url)
        return
      }
      const stored = JSON.parse(sessionStorage.getItem('katibaUserSession') || '{}')
      saveSession(account, { access: stored.access, refresh: stored.refresh })
      setReady(true)
    }).catch(err => { if (active) setError(err.message) })
    return () => { active = false }
  }, [role])
  if (error) return <main className="editor-entry"><section className="editor-entry-card"><h1>Workspace unavailable</h1><p role="alert">{error}</p><a href="/workspace">Return to workspace sign in</a></section></main>
  return ready ? children : <main className="workspace-loading"><p role="status">Checking workspace access…</p></main>
}
