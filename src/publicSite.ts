/**
 * The public paper, which readers use. The studio links to it ("Back to Katiba News") but
 * never serves its pages. Override at build time with VITE_PUBLIC_SITE_URL.
 */
const PUBLIC_SITE_URL = (
  import.meta.env.VITE_PUBLIC_SITE_URL ||
  (import.meta.env.DEV ? 'http://localhost:5173' : 'https://katibanews.co.ke')
).replace(/\/+$/, '')

/** Absolute URL of a page on the public paper. */
export const publicUrl = (path = '/') => `${PUBLIC_SITE_URL}${path}`
