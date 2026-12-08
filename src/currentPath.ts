/** Old URLs that still appear in bookmarks and emails, mapped to their current page. */
const LEGACY_LOGIN: Record<string, string> = {
  '/editor': '/editor/login',
  '/edtior': '/editor/login',
  '/administration': '/administration/login',
}

/** Rewrite legacy URLs in place (no reload) and return the path to route on. */
export function currentPath(): string {
  let path = window.location.pathname.replace(/\/+$/, '') || '/'
  if (LEGACY_LOGIN[path]) {
    path = LEGACY_LOGIN[path]
    window.history.replaceState(null, '', path)
  }
  return path
}
