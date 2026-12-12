import { useState } from 'react'
import NewsImage from './NewsImage'
import { uploadImage } from '../api'
import type { UploadedImage } from '../api'

/**
 * Upload a featured image, or link to one hosted elsewhere (as in the article editor), and
 * describe it. Nothing changes on the story until Save. An upload and a link replace each other.
 */
export default function FeaturedImage({ image, link, alt, caption, editable, onImage, onLink, onAlt, onCaption, onBusy }: {
  image: UploadedImage | null; link: string; alt: string; caption: string; editable: boolean
  onImage: (image: UploadedImage | null) => void; onLink: (url: string) => void; onAlt: (text: string) => void
  onCaption: (text: string) => void; onBusy: (busy: boolean) => void
}) {
  const [error, setError] = useState('')
  const [uploading, setUploading] = useState(false)
  async function upload(file: File) {
    setError(''); setUploading(true); onBusy(true)
    try { onImage(await uploadImage(file)); onLink('') }
    catch (err) { setError(err instanceof Error ? err.message : 'Image upload failed.') }
    finally { setUploading(false); onBusy(false) }
  }
  const shown = image?.url || (/^https:\/\/\S+$/i.test(link.trim()) ? link.trim() : '')
  const linkError = link.trim() && !/^https:\/\//i.test(link.trim()) ? 'Use an image link that starts with https://.' : ''
  return <section className="nd-featured-image">
    <h3>Featured image</h3>
    {shown && <figure><NewsImage src={shown} alt={alt} />{caption && <figcaption>{caption}</figcaption>}</figure>}
    {editable && <label>{image ? 'Replace image' : 'Upload image'}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={uploading} onChange={event => { const file = event.target.files?.[0]; if (file) void upload(file); event.target.value = '' }} /></label>}
    {uploading && <p role="status">Uploading image…</p>}
    {error && <p role="alert" className="nd-error">{error}</p>}
    {editable && <p className="nd-hint">JPEG, PNG or WebP · Up to 5 MB and 20 megapixels</p>}
    {editable && !image && <label>Or use an external image URL<input type="url" inputMode="url" maxLength={500} value={link} disabled={uploading} placeholder="https://example.com/image.jpg" aria-invalid={linkError ? true : undefined} onChange={event => onLink(event.target.value)} /></label>}
    {editable && linkError && <p role="alert" className="nd-error">{linkError}</p>}
    {!editable && !image && link && <p className="nd-hint">Image hosted at {link}</p>}
    {(image || link.trim()) && editable && <div className="nd-image-details"><label>Featured image alt text (required)<input required maxLength={300} value={alt} onChange={event => onAlt(event.target.value)} placeholder="Describe the image for readers who cannot see it" /></label><label>Featured image caption<input maxLength={500} value={caption} onChange={event => onCaption(event.target.value)} /></label><button type="button" disabled={uploading} onClick={() => { onImage(null); onLink('') }}>Remove featured image</button></div>}
  </section>
}
