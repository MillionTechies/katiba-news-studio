import { useState } from 'react'
import { heldRoles, switchWorkspace } from '../../auth/session'
import type { NewsroomRole } from '../../auth/session'
import './workspace-controls.css'

const LABEL: Record<NewsroomRole, string> = { Author: 'Writer', Editor: 'Editor' }

/** Writer | Editor toggle, shown only to accounts that hold both newsroom roles. */
export function WorkspaceSwitch({ current, disabled }: { current: NewsroomRole; disabled?: boolean }) {
  const [switching, setSwitching] = useState(false)
  const [error, setError] = useState('')
  const roles = heldRoles()
  if (!(roles.includes('Author') && roles.includes('Editor'))) return null
  async function open(role: NewsroomRole) {
    if (role === current) return
    setSwitching(true); setError('')
    try { await switchWorkspace(role) }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not switch workspace.'); setSwitching(false) }
  }
  return <div className="workspace-switch">
    <div role="group" aria-label="Workspace">
      {(['Author', 'Editor'] as const).map(role => <button key={role} type="button" aria-pressed={role === current} disabled={disabled || switching} onClick={() => void open(role)}>{LABEL[role]}</button>)}
    </div>
    {error && <p className="workspace-switch-error" role="alert">{error}</p>}
  </div>
}
