import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'

/** Below this width the workspace navigation becomes a slide-in drawer. Keep in step with mobile.css. */
export const DRAWER_QUERY = '(max-width: 860px)'

function subscribe(onChange: () => void) {
  const query = window.matchMedia(DRAWER_QUERY)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}
const isNarrow = () => window.matchMedia(DRAWER_QUERY).matches

/**
 * Open/close state for the phone navigation drawer: closes on Escape (returning focus to the
 * menu button), when the screen grows to desktop width, and stops the page behind it scrolling.
 */
export function useMobileDrawer() {
  const narrow = useSyncExternalStore(subscribe, isNarrow, () => false)
  const [requested, setOpen] = useState(false)
  const open = narrow && requested
  const menuButton = useRef<HTMLButtonElement>(null)
  const drawer = useRef<HTMLElement>(null)
  const close = useCallback((returnFocus = false) => {
    setOpen(false)
    if (returnFocus) menuButton.current?.focus()
  }, [])

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') close(true) }
    document.addEventListener('keydown', onKey)
    document.documentElement.classList.add('workspace-drawer-open')
    // Move focus into the drawer so keyboard and screen-reader users land in the menu.
    drawer.current?.querySelector<HTMLElement>('[aria-current="page"], nav a, nav button')?.focus()
    return () => {
      document.removeEventListener('keydown', onKey)
      document.documentElement.classList.remove('workspace-drawer-open')
    }
  }, [open, close])

  return {
    narrow, open, menuButton, drawer, close,
    toggle: () => setOpen(value => !value),
    /** Props for the drawer element: hidden from keyboard and screen readers while closed. */
    drawerProps: { ref: drawer, inert: narrow && !open ? true : undefined, 'data-open': open || undefined } as const,
  }
}
