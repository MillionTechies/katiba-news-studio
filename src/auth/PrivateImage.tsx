import { useEffect, useState } from 'react'
import type { ImgHTMLAttributes } from 'react'
import { sessionFetch } from './session'

/** Attach a token only to protected image URLs on our own origin. */
export default function PrivateImage({ src = '', ...props }: ImgHTMLAttributes<HTMLImageElement>) {
  const url = new URL(src || '/', window.location.origin)
  const protectedImage = url.origin === window.location.origin && url.pathname.startsWith('/media/articles/images/')
  const [loaded, setLoaded] = useState<{src: string; url: string} | null>(null)
  useEffect(() => {
    if (!protectedImage) return
    let active = true
    let objectUrl = ''
    void sessionFetch(url.pathname).then(async response => {
      if (!response.ok) throw new Error('Image unavailable')
      const blob = await response.blob()
      if (active) { objectUrl = URL.createObjectURL(blob); setLoaded({ src, url: objectUrl }) }
    }).catch(() => { /* Leave an accessible placeholder when access is denied. */ })
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl) }
  }, [src, protectedImage, url.pathname])
  if (protectedImage && loaded?.src !== src) return <span role="status">Image unavailable or loading…</span>
  return <img {...props} src={protectedImage ? loaded?.url : src} />
}
