import type { RefObject } from 'react'
import { Menu, X } from 'lucide-react'

/** The phone top bar: menu button, brand and the current page, sticky while scrolling. */
export function MobileBar({ workspace, page, open, onToggle, onClose, menuButton, drawerId }: {
  workspace: string; page?: string; open: boolean; onToggle: () => void; onClose: () => void
  menuButton: RefObject<HTMLButtonElement | null>; drawerId: string
}) {
  return <>
    <div className="workspace-mobile-bar">
      <button ref={menuButton} type="button" className="workspace-menu-button" aria-expanded={open} aria-controls={drawerId} aria-label={open ? 'Close menu' : 'Open menu'} onClick={onToggle}>
        {open ? <X size={22} aria-hidden="true" /> : <Menu size={22} aria-hidden="true" />}
      </button>
      <span className="workspace-brand-mark" aria-hidden="true">K</span>
      <span className="workspace-mobile-title"><strong>{page || 'Katiba News'}</strong><small>{workspace}</small></span>
    </div>
    {open && <button type="button" className="workspace-drawer-backdrop" aria-label="Close menu" tabIndex={-1} onClick={onClose} />}
  </>
}
