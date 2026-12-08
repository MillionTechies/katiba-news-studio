export type WorkspaceAccount = {
  profile_picture_url?: string | null
  username: string
  role: 'Author' | 'Editor' | 'Administrator' | 'Superuser' | null
  workspace_url: string | null
}
export function saveSession(account: WorkspaceAccount, tokens: { access: string; refresh?: string }) {
  sessionStorage.removeItem('katibaEditorSession')
  sessionStorage.removeItem('katibaAdminSession')
  sessionStorage.setItem('katibaUserSession', JSON.stringify({ username: account.username, role: account.role, profile_picture_url: account.profile_picture_url || null, ...tokens }))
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
  const profile = await fetch('/api/users/me/', { credentials: 'omit', headers: { Authorization: `Bearer ${tokens.access}` } })
  if (!profile.ok) throw new Error('Could not verify your workspace access.')
  const account: WorkspaceAccount = await profile.json()
  if (!account.workspace_url) throw new Error('This account does not have workspace access yet. Ask your administrator to assign Writer or Editor access.')
  if (account.role !== role) throw new Error(`This isn't ${/^[AEIOU]/.test(label) ? 'an' : 'a'} ${label.toLowerCase()} account. Use the sign-in for your role.`)
  saveSession(account, tokens)
  return account.workspace_url
}
