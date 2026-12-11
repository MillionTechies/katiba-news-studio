export type NewsroomRole = 'Author' | 'Editor'
export type WorkspaceAccount = {
  profile_picture_url?: string | null
  username: string
  /** The role this request acted in: the open workspace's, for an account holding both. */
  role: NewsroomRole | 'Administrator' | 'Superuser' | null
  /** Every newsroom role the account holds. */
  roles?: NewsroomRole[]
  workspace_url: string | null
}
export function saveSession(account: WorkspaceAccount, tokens: { access: string; refresh?: string }) {
  sessionStorage.removeItem('katibaEditorSession')
  sessionStorage.removeItem('katibaAdminSession')
  sessionStorage.setItem('katibaUserSession', JSON.stringify({ username: account.username, role: account.role, roles: account.roles || [], profile_picture_url: account.profile_picture_url || null, ...tokens }))
}

function savedSession(): { role?: string; roles?: NewsroomRole[] } {
  try { return JSON.parse(sessionStorage.getItem('katibaUserSession') || '{}') } catch { return {} }
}

/** Newsroom roles this tab's account holds, as last confirmed by the server. */
export function heldRoles(): NewsroomRole[] {
  const roles = savedSession().roles
  return Array.isArray(roles) ? roles.filter(role => role === 'Author' || role === 'Editor') : []
}

/**
 * Act in `role` from now on in this tab, if the account holds it. The backend reads the role
 * from the X-Newsroom-Role header that sessionFetch sends; it only chooses between roles the
 * account already holds, so this never widens access.
 */
export function actAs(role: NewsroomRole): boolean {
  const session = savedSession()
  if (!heldRoles().includes(role)) return false
  if (session.role !== role) sessionStorage.setItem('katibaUserSession', JSON.stringify({ ...session, role }))
  return true
}

/** Open the workspace for the account's other role, after the server confirms it is held. */
export async function switchWorkspace(role: NewsroomRole) {
  if (!actAs(role)) throw new Error('This account does not have that workspace.')
  const response = await sessionFetch('/api/users/me/')
  if (!response.ok) throw new Error('Could not switch workspace. Sign in again.')
  const account: WorkspaceAccount = await response.json()
  if (account.role !== role || !account.workspace_url) throw new Error('This account no longer has that workspace.')
  window.location.assign(account.workspace_url)
}

/** Shared token refresh and revocation for all account workspaces. */
export function sessionKey() { return 'katibaUserSession' }
const refreshing = new Map<string, Promise<boolean>>()
export async function sessionFetch(input: RequestInfo | URL, options: RequestInit = {}): Promise<Response> {
  const target = new URL(input instanceof Request ? input.url : String(input), window.location.origin)
  if (target.origin !== window.location.origin) throw new Error('Authenticated requests must stay on this site.')
  const key = sessionKey()
  const saved = () => { try { return JSON.parse(sessionStorage.getItem(key) || '{}') } catch { return {} } }
  const send = () => {
    const headers = new Headers(options.headers)
    const account = saved()
    if (account.access) headers.set('Authorization', `Bearer ${account.access}`)
    if ((account.role === 'Author' || account.role === 'Editor') && !headers.has('X-Newsroom-Role')) headers.set('X-Newsroom-Role', account.role)
    return fetch(input, { ...options, headers, credentials: 'omit' })
  }
  let response = await send()
  if (response.status !== 401 || !saved().refresh) return response
  if (!refreshing.has(key)) {
    const account = saved()
    refreshing.set(key, (async () => {
      const refresh = await fetch('/api/users/token/refresh/', { method: 'POST', credentials: 'omit', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh: account.refresh }) })
      if (!refresh.ok) { if (saved().refresh === account.refresh) sessionStorage.removeItem(key); return false }
      const tokens = await refresh.json()
      // A sign-out or account switch while refresh was pending must remain effective.
      if (saved().refresh !== account.refresh) return false
      sessionStorage.setItem(key, JSON.stringify({ ...account, ...tokens }))
      return true
    })().finally(() => refreshing.delete(key)))
  }
  if (await refreshing.get(key)) response = await send()
  return response
}
export async function signOut(destination: string) {
  const key = sessionKey()
  try { await sessionFetch('/api/users/logout/', { method: 'POST' }) }
  finally {
    sessionStorage.removeItem(key)
    sessionStorage.removeItem('katibaEditorSession')
    sessionStorage.removeItem('katibaAdminSession')
    window.location.assign(destination)
  }
}

/**
 * Sign in to one staff workspace and return where to go next. Throws a readable error when the
 * credentials are wrong or the account belongs to a different workspace.
 */
export async function signInToWorkspace(username: string, password: string, role: 'Author' | 'Editor' | 'Administrator', label: string): Promise<string> {
  const response = await fetch('/api/users/login/', { method: 'POST', credentials: 'omit', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password }) })
  const tokens = await response.json()
  if (!response.ok || !tokens.access) throw new Error(tokens.detail || 'Check your username and password.')
  // Ask to act in the role of this sign-in page: an account holding both roles may use either.
  const acting: Record<string, string> = role === 'Administrator' ? {} : { 'X-Newsroom-Role': role }
  const profile = await fetch('/api/users/me/', { credentials: 'omit', headers: { Authorization: `Bearer ${tokens.access}`, ...acting } })
  if (!profile.ok) throw new Error('Could not verify your workspace access.')
  const account: WorkspaceAccount = await profile.json()
  if (!account.workspace_url) throw new Error('This account does not have workspace access yet. Ask your administrator to assign Writer or Editor access.')
  if (account.role !== role) throw new Error(`This isn't ${/^[AEIOU]/.test(label) ? 'an' : 'a'} ${label.toLowerCase()} account. Use the sign-in for your role.`)
  saveSession(account, tokens)
  return account.workspace_url
}
