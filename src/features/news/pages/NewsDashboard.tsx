import { ProfilePhoto } from '../../../dashboard/components/ProfilePhoto'
import ProfileForm from '../../profile/ProfileForm'
import './newsroom-design.css'
import { CircleCheck, Clock3, FileText, FolderOpen, Globe2, House, RotateCcw, Search, Sparkles } from 'lucide-react'
import { DashboardLayout, ThemeToggle, WorkspaceSwitch } from '../../../dashboard'
import { RoleRequest } from '../../access/RoleRequest'
import { lazy, Suspense, useEffect, useState } from 'react'
import type { ComponentProps, FormEvent } from 'react'
import { api, all } from '../api'
import type { UploadedImage } from '../api'
const LazyRichTextEditor = lazy(() => import('../components/RichTextEditor'))
function RichTextEditor(props: ComponentProps<typeof LazyRichTextEditor>) {
  return <Suspense fallback={<p role="status">Loading editor…</p>}><LazyRichTextEditor {...props} /></Suspense>
}
import FeaturedImage from '../components/FeaturedImage'
import NewsImage from '../components/NewsImage'
import NewsContentManager from '../components/NewsContentManager'
import ContentReview from '../components/ContentReview'
import WorkspaceTools from '../../dashboard/WorkspaceTools'
import { signOut } from '../../../auth/session'
import EditorDesk from '../components/EditorDesk'
import EventManager from '../../events/EventManager'
import Readership from '../../analytics/Readership'
import { publicUrl } from '../../../publicSite'

type Access = { id: number; username: string; can_write: boolean; can_review: boolean }
type Category = { id: number; name: string }
type Story = { id: number; title: string; content: string; category: number; category_name: string; author: number; author_username: string; status: string; feedback: string; updated_at: string; submitted_at?: string | null; featured_image: string | null; featured_image_url: string | null; featured_image_external_url?: string; is_active?: boolean; author_name?: string; featured_image_alt: string; featured_image_caption: string }
const statuses = ['draft', 'submitted', 'approved', 'rejected', 'published']

const statusIcons = { draft: FileText, submitted: Clock3, approved: CircleCheck, rejected: RotateCcw, published: Globe2 }

export default function NewsDashboard() {
  const [route, setRoute] = useState(window.location.pathname)
  const [access, setAccess] = useState<Access | null>(null)
  const [mode, setMode] = useState<'writer' | 'editor'>('writer')
  const [stories, setStories] = useState<Story[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [selected, setSelected] = useState<Story | null>(null)
  const [composing, setComposing] = useState(false)
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [category, setCategory] = useState('')
  const [feedback, setFeedback] = useState('')
  const [categoryName, setCategoryName] = useState('')
  const [categoryId, setCategoryId] = useState<number | null>(null)
  const [filter, setFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [tab, setTab] = useState<'overview' | 'stories' | 'categories' | 'profile' | 'content' | 'comments' | 'media' | 'events' | 'readership'>('overview')
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [featuredImage, setFeaturedImage] = useState<UploadedImage | null>(null)
  const [featuredLink, setFeaturedLink] = useState('')
  const [featuredAlt, setFeaturedAlt] = useState('')
  const [featuredCaption, setFeaturedCaption] = useState('')
  const [uploading, setUploading] = useState(false)
  const [preview, setPreview] = useState(false)
  const [addingCategory, setAddingCategory] = useState(false)
  const [newCategoryName, setNewCategoryName] = useState('')

  useEffect(() => {
    let active = true
    async function load() {
      try {
        const user = await api<Access>('/api/news/dashboard/')
        const [news, groups] = await Promise.all([all<Story>('/api/news/stories/'), all<Category>('/api/news/categories/')])
        if (user.can_write === user.can_review) throw new Error('Could not tell which workspace to open. Sign in again from the Writer or Editor page.')
        if (active) { setAccess(user); setMode(user.can_write ? 'writer' : 'editor'); setFilter(user.can_write ? 'all' : 'submitted'); setStories(news); setCategories(groups) }
      } catch (err) { if (active) setError(err instanceof Error ? err.message : 'Could not load the newsroom.') }
      finally { if (active) setLoading(false) }
    }
    void load()
    return () => { active = false }
  }, [])

  async function mutate(work: () => Promise<unknown>, message: string) {
    setBusy(true); setError(''); setNotice('')
    try {
      await work()
      const [news, groups] = await Promise.all([all<Story>('/api/news/stories/'), all<Category>('/api/news/categories/')])
      setStories(news); setCategories(groups); setNotice(message)
      setComposing(false); setSelected(null); setDeleting(false); if (composing) navigate('stories', true)
    } catch (err) { setError(err instanceof Error ? err.message : 'The action could not be completed.') }
    finally { setBusy(false) }
  }

  function open(story: Story | null) {
    navigate(`stories/${story?.id || 'new'}`)
  }

  function fillStory(story: Story | null) {
    setPreview(false); setAddingCategory(false); setNewCategoryName('')
    setFeaturedImage(story?.featured_image && story.featured_image_url ? { id: story.featured_image, url: story.featured_image_url } : null)
    setFeaturedLink(story?.featured_image_external_url || '')
    setFeaturedAlt(story?.featured_image_alt || ''); setFeaturedCaption(story?.featured_image_caption || '')
    setSelected(story); setComposing(true); setTitle(story?.title || ''); setContent(story?.content || '')
    setCategory(String(story?.category || categories[0]?.id || '')); setFeedback(''); setDeleting(false); setError(''); setNotice('')
  }

  const ownEditable = selected?.author === access?.id && ['draft', 'rejected', 'published'].includes(selected?.status || '')
  const ownLive = ownEditable && selected?.status === 'published'
  const editable = !selected ? mode === 'writer' : mode === 'writer' ? ownEditable : selected.status === 'submitted'
  const reviewable = mode === 'editor' && selected?.status === 'submitted'
  const scoped = stories.filter(story => mode === 'writer' ? story.author === access?.id : story.status !== 'draft')
  const dirty = selected && (title !== selected.title || content !== selected.content || category !== String(selected.category) || (featuredImage?.id || null) !== selected.featured_image || featuredLink.trim() !== (selected.featured_image_external_url || '') || featuredAlt !== selected.featured_image_alt || featuredCaption !== selected.featured_image_caption)

  const basePath = `/news/dashboard/${mode}`
  function navigate(page: string, saved = false) {
    let warnBeforeLeaving = true
    try {
      const preferences = JSON.parse(localStorage.getItem('katibaAuthorPreferences') || '{}')
      warnBeforeLeaving = preferences.warn_unsaved_edits !== false
    } catch {
      // Keep the safe default of warning before discarding edits.
    }
    if (warnBeforeLeaving && !saved && (dirty || (!selected && composing && (title || content))) && !window.confirm('Leave this page and discard unsaved changes?')) return
    const path = page === 'overview' ? basePath : `${basePath}/${page}`
    window.history.pushState(null, '', path)
    setRoute(path)
  }

  useEffect(() => {
    const onPop = () => setRoute(window.location.pathname)
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  useEffect(() => {
    if (!access) return
    let active = true
    queueMicrotask(() => {
    if (!active) return
    const parts = route.replace(/^\/news\/dashboard\/?/, '').split('/').filter(Boolean)
    const page = ['writer', 'editor'].includes(parts[0]) ? parts.slice(1) : parts
    const canonical = `${basePath}${page.length ? '/' + page.join('/') : ''}`
    if (route !== canonical) { window.history.replaceState(null, '', canonical); setRoute(canonical); return }
    setTab(page[0] === 'readership' && mode === 'editor' ? 'readership' : page[0] === 'events' && mode === 'editor' ? 'events' : page[0] === 'content' ? 'content' : page[0] === 'comments' ? 'comments' : page[0] === 'media' ? 'media' : page[0] === 'profile' ? 'profile' : page[0] === 'categories' ? 'categories' : page[0] === 'stories' ? 'stories' : 'overview')
    if (page[0] === 'stories' && page[1]) {
      const story = stories.find(item => String(item.id) === page[1])
      if (page[1] === 'new' && mode === 'writer') fillStory(null)
      else if (story) fillStory(story)
      else { setComposing(false); setError('This story is unavailable. Choose a story from your workspace.') }
    } else { setComposing(false); setSelected(null) }
    })
    return () => { active = false }
    // Initialize the form on navigation only; refreshes must not overwrite edits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route, access, basePath])

  useEffect(() => {
    if (!composing || !(dirty || (!selected && (title || content)))) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [composing, dirty, selected, title, content])

  function save(event: FormEvent) {
    event.preventDefault()
    void mutate(() => api(selected ? `/api/news/stories/${selected.id}/` : '/api/news/stories/', selected ? 'PATCH' : 'POST', { title, content, category: Number(category), featured_image: featuredImage?.id || null, featured_image_external_url: featuredImage ? '' : featuredLink.trim(), featured_image_alt: featuredAlt, featured_image_caption: featuredCaption }), ownLive ? 'Your changes are live.' : 'Story saved.')
  }

  async function addCategoryToStory() {
    if (!newCategoryName.trim()) return
    setBusy(true); setError('')
    try {
      const added = await api<Category>('/api/news/categories/', 'POST', { name: newCategoryName.trim() })
      setCategories(current => [...current, added].sort((a, b) => a.name.localeCompare(b.name)))
      setCategory(String(added.id)); setAddingCategory(false); setNewCategoryName('')
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not add category.') }
    finally { setBusy(false) }
  }

  function transition(action: string) {
    if (!selected) return
    void mutate(() => api(`/api/news/stories/${selected.id}/${action}/`, 'POST', action === 'submit' || action === 'publish' ? {} : { feedback }), action === 'submit' ? 'Sent to the editor.' : `Story ${action === 'approve' ? 'approved' : action === 'publish' ? 'published' : 'returned'}.`)
  }

  return <DashboardLayout className="newsroom-workspace" workspace={mode === 'editor' ? 'EDITORIAL WORKSPACE' : 'AUTHOR WORKSPACE'} items={[
    ...(mode === 'writer' ? [
      { id: 'author-dashboard', label: 'Overview', href: '/author/dashboard' },
    ] : []),
    { id: 'overview', label: mode === 'writer' ? 'News Author' : 'Dashboard' },
    { id: 'stories', label: mode === 'writer' ? 'My stories' : 'Submission queue', parentId: mode === 'writer' ? 'overview' : undefined },
    { id: 'categories', label: 'Categories', parentId: mode === 'writer' ? 'overview' : undefined },
    ...(mode === 'writer' ? [{ id: 'articles', label: 'Articles', href: '/author/dashboard?tab=articles' }, { id: 'blogs', label: 'Blogs', href: '/author/dashboard?tab=blogs' }, { id: 'events', label: 'Events', href: '/author/dashboard?tab=events' }] : []),
    ...(mode === 'editor' ? [{ id: 'content', label: 'Articles & blogs' }, { id: 'events', label: 'Events' }, { id: 'readership', label: 'Readership' }, { id: 'comments', label: 'Comments' }, { id: 'media', label: 'Media library' }] : []),
    ...(mode === 'writer' ? [
      { id: 'analytics', label: 'Analytics', href: '/author/dashboard?tab=analytics' },
      { id: 'media', label: 'Media library', href: '/author/dashboard?tab=media' },
      { id: 'comments', label: 'Comments', href: '/author/dashboard?tab=comments' },
      { id: 'settings', label: 'Settings', href: '/author/dashboard?tab=settings' },
      { id: 'profile', label: 'My profile' },
    ] : []),
  ]} activeItem={tab} onNavigate={navigate} disabled={busy || uploading}>
      <header className="nd-top"><nav className="nd-breadcrumbs" aria-label="Breadcrumb"><a href={publicUrl()}>Katiba News</a><span aria-hidden="true">/</span>{tab === 'overview' ? <span aria-current="page">Dashboard</span> : <><button disabled={busy || uploading} onClick={() => navigate('overview')}>Dashboard</button><span aria-hidden="true">/</span>{composing ? <><button disabled={busy || uploading} onClick={() => navigate('stories')}>{mode === 'writer' ? 'My stories' : 'Submission queue'}</button><span aria-hidden="true">/</span><span className="nd-current-crumb" aria-current="page">{selected?.title || 'New story'}{preview ? ' · Preview' : ''}</span></> : <span aria-current="page">{tab === 'profile' ? 'Profile' : tab === 'categories' ? 'Categories' : tab === 'events' ? 'Events' : tab === 'readership' ? 'Readership' : tab === 'content' ? 'Articles & blogs' : tab === 'comments' ? 'Comments' : tab === 'media' ? 'Media library' : mode === 'writer' ? 'My stories' : 'Review desk'}</span>}</>}</nav><form className="nd-global-search" onSubmit={event => { event.preventDefault(); navigate('stories') }}><label htmlFor="newsroom-search">Search newsroom</label><input id="newsroom-search" type="search" placeholder="Search your news, headlines, or topics…" value={search} disabled={busy || uploading} onChange={event => setSearch(event.target.value)} /><button disabled={busy || uploading} aria-label="Search news"><Search size={18} aria-hidden="true" /></button></form><div className="nd-account"><WorkspaceSwitch current={mode === 'editor' ? 'Editor' : 'Author'} disabled={busy || uploading} /><ThemeToggle /><div className="nd-account-profile">
  <ProfilePhoto initials={(access?.username || 'N').slice(0, 1).toUpperCase()} />
  <span>
    <strong>{access?.username || 'Newsroom'}</strong>
    <small>{mode === 'writer' ? 'Author' : 'Editor'}</small>
  </span>
</div>{access && <button disabled={busy || uploading} onClick={() => void signOut('/workspace')}>Sign out</button>}</div></header>

      {loading ? <p role="status">Loading your dashboard…</p> : <>
        <div className="nd-heading"><div><p className="nd-eyebrow">{mode === 'writer' ? 'YOUR WORDS, YOUR WORKSPACE' : 'THE EDITORIAL DESK'}</p><h1>{composing ? (mode === 'editor' ? selected?.status === 'submitted' ? 'Review submission' : 'Editorial decision' : selected ? 'Edit story' : 'Create a story') : tab === 'profile' ? 'My profile' : tab === 'content' ? 'Articles & blogs' : tab === 'events' ? 'Events' : tab === 'readership' ? 'Readership' : tab === 'comments' ? 'Reader comments' : tab === 'media' ? 'Media library' : tab === 'categories' ? 'News categories' : tab === 'stories' ? (mode === 'writer' ? 'My stories' : 'Review desk') : `Welcome back, ${access?.username || 'there'}!`}</h1><p>{tab === 'profile' ? 'Your byline, experience, and reporting interests, all in one place.' : tab === 'events' ? 'Forums, workshops and webinars readers can join.' : tab === 'readership' ? 'How many real people visit the home page and read each section.' : mode === 'writer' ? 'Write, refine, and follow your stories through review.' : 'Review submissions, refine the reporting, and make your decision.'}</p></div>{access && mode === 'writer' && !composing && ['overview', 'stories'].includes(tab) && <button className="nd-primary" disabled={busy || uploading} onClick={() => open(null)}>+ Create news</button>}</div>
        {error && <div className="nd-error" role="alert">{error}</div>}
        {notice && <div className="nd-notice" role="status">{notice}</div>}
        {!access ? <section className="nd-panel nd-empty"><h2>Your newsroom account is required</h2><p>Use the existing sign-in page with your Writer (Author) or Editor account.</p><a href="/">Go to Katiba sign-in →</a></section> : <>
          {tab === 'readership' && mode === 'editor' ? <Readership /> : tab === 'events' && mode === 'editor' ? <EventManager role="editor" /> : tab === 'content' && mode === 'editor' ? <ContentReview /> : tab === 'comments' || tab === 'media' ? <WorkspaceTools key={tab} tool={tab} /> : tab !== 'categories' ? <>
            {!composing && tab === 'overview' && <section className="nd-stats">{(mode === 'writer' ? statuses : ['submitted', 'approved', 'rejected', 'published']).map(status => <button key={status} className={`nd-stat-${status}`} onClick={() => { setFilter(status); navigate('stories') }}><span>{status === 'submitted' ? 'Awaiting review' : status === 'rejected' ? 'Needs changes' : status}</span><strong>{scoped.filter(story => story.status === status).length}</strong><small>View stories →</small><span className={`nd-stat-symbol nd-${status}`} aria-hidden="true">{(() => { const Icon = statusIcons[status as keyof typeof statusIcons]; return <Icon size={21} strokeWidth={1.8} /> })()}</span></button>)}</section>}
            {tab === 'overview' && mode === 'writer' && <div className="nd-overview-grid">
              <section className="nd-panel nd-recent"><div className="nd-panel-heading"><div><h2>{mode === 'writer' ? 'Your recent stories' : 'Latest submissions'}</h2><p>A little progress, every day.</p></div><button onClick={() => navigate('stories')}>View all →</button></div>
                {!scoped.length ? <div className="nd-empty"><h3>{mode === 'writer' ? 'Your voice belongs here' : 'Your review desk is up to date'}</h3><p>{mode === 'writer' ? 'Start your first story and bring a fresh perspective.' : 'Stories will appear when writers submit them for review.'}</p></div> : [...scoped].sort((a, b) => b.updated_at.localeCompare(a.updated_at)).slice(0, 5).map(story => <button className="nd-story-row" key={story.id} onClick={() => open(story)}><span className="nd-story-icon"><FileText size={18} aria-hidden="true" /></span><span><strong>{story.title}</strong><small>{story.category_name} · {story.author_username}</small></span><span className={`nd-badge nd-${story.status}`}>{story.status}</span><span>→</span></button>)}
              </section>
              <aside className="nd-overview-side"><section className="nd-voice"><span aria-hidden="true"><Sparkles size={22} /></span><h2>{mode === 'writer' ? 'Share your voice' : 'Make every story count'}</h2><p>{mode === 'writer' ? 'Write, inform, inspire. Your perspective matters.' : 'Help clear, thoughtful reporting reach our readers.'}</p><button className="nd-primary" onClick={() => mode === 'writer' ? open(null) : (setFilter('submitted'), navigate('stories'))}>{mode === 'writer' ? 'Create a new story' : 'Review submissions'} →</button></section>
              <section className="nd-panel"><h2>Quick links</h2><button className="nd-quick-link" onClick={() => navigate('stories')}><FileText size={16} aria-hidden="true" /> {mode === 'writer' ? 'Manage my stories' : 'Open review desk'} <span>→</span></button><button className="nd-quick-link" onClick={() => navigate('categories')}><FolderOpen size={16} aria-hidden="true" /> News categories <span>→</span></button><a className="nd-quick-link" href={publicUrl()}><House size={16} aria-hidden="true" /> Visit Katiba News <span>→</span></a></section></aside>
              <section className="nd-panel"><h2>Recent activity</h2>{[...scoped].sort((a, b) => b.updated_at.localeCompare(a.updated_at)).slice(0, 4).map(story => <div className="nd-activity" key={story.id}><span className="nd-activity-dot" /><div><strong>{story.title}</strong><p>{story.status === 'submitted' ? 'Sent for editorial review' : story.status === 'approved' ? 'Approved by the editorial desk' : story.status === 'rejected' ? 'Returned with editorial feedback' : 'Draft updated'}</p></div><time>{new Date(story.updated_at).toLocaleDateString('en-KE', { month: 'short', day: 'numeric', timeZone: 'Africa/Nairobi' })}</time></div>)}{!scoped.length && <p>Story updates will appear here as your newsroom gets going.</p>}</section>
              <section className="nd-panel"><h2>Story pipeline</h2><div className="nd-pipeline">{statuses.filter(status => mode === 'writer' || status !== 'draft').map(status => <button key={status} onClick={() => { setFilter(status); navigate('stories') }}><span>{status === 'submitted' ? 'In review' : status === 'rejected' ? 'Needs changes' : status}<strong>{scoped.filter(story => story.status === status).length}</strong></span><meter aria-label={`${status} stories`} min={0} max={Math.max(1, scoped.length)} value={scoped.filter(story => story.status === status).length} /></button>)}</div><h3>Keep your newsroom moving</h3><p>{mode === 'writer' ? 'Save a draft, refine your reporting, then submit it to the editorial desk.' : 'Open a submission to edit the story, preview it, and approve it or return it with feedback.'}</p><div className="nd-workspace-summary"><strong>{categories.length}</strong><span>categories to keep reporting organised</span></div></section>
            </div>}
            {tab === 'overview' && mode === 'editor' && <div className="nd-editor-overview"><EditorDesk stories={scoped} categories={categories} filter={filter} onFilter={setFilter} search={search} onSearch={setSearch} onOpen={story => open(stories.find(item => item.id === story.id)!)} disabled={busy || uploading} overview /><aside className="nd-panel nd-editor-mission"><p className="nd-eyebrow">THE EDITORIAL DESK</p><h2>Quality before approval</h2><p>Writers create the reporting. You verify, refine, and decide whether a submission is ready.</p><button className="nd-primary" onClick={() => { setFilter('submitted'); navigate('stories') }}>Open submission queue →</button><h3>Manage the newsroom</h3><button className="nd-quick-link" onClick={() => navigate('categories')}>Manage news categories →</button><p className="nd-hint">Approve the story first, then publish it from its review screen. Published news is available to readers.</p><RoleRequest /></aside></div>}
            {tab === 'profile' && mode === 'writer' && <section className="nd-panel nd-profile-panel">
              <ProfileForm
                mode="edit"
                header={<div className="nd-profile-summary"><ProfilePhoto initials={access.username.slice(0, 2).toUpperCase()} large /><div><h3>Your author profile</h3><p>The essentials editors need to know about you.</p></div></div>}
              />
            </section>}

            {composing && <section className="nd-panel nd-compose"><div className="nd-compose-status"><span className={`nd-badge nd-${selected?.status || 'draft'}`}>{selected?.status || 'New draft'}</span>{ownLive && <span className="nd-badge nd-hidden-badge">{selected?.is_active === false ? 'Hidden from readers' : 'Live · edits publish on save'}</span>}<span>{dirty || (!selected && (title || content)) ? 'Unsaved changes' : selected ? 'Saved story' : 'Start your draft'}</span><span>{new DOMParser().parseFromString(content, 'text/html').body.textContent?.trim().split(/\s+/).filter(Boolean).length || 0} words</span></div><div className="nd-panel-heading"><h2>{selected ? editable ? 'Edit story' : 'Story details' : 'Create a news draft'}</h2><div className="nd-actions"><button type="button" disabled={uploading} onClick={() => setPreview(!preview)}>{preview ? 'Back to editing' : 'Preview story'}</button><button disabled={busy || uploading} onClick={() => navigate('stories')}>← Back to stories</button></div></div>
              {preview ? <article className="nd-story-preview"><p className="nd-eyebrow">{categories.find(item => String(item.id) === category)?.name}</p><h1>{title || 'Untitled story'}</h1><p>By {selected?.author_name || 'your name'}</p>{(featuredImage || /^https:\/\//i.test(featuredLink.trim())) && <figure><NewsImage src={featuredImage?.url || featuredLink.trim()} alt={featuredAlt} />{featuredCaption && <figcaption>{featuredCaption}</figcaption>}</figure>}<RichTextEditor key={`preview-${selected?.id || 'new'}`} value={content} editable={false} /></article> : <form onSubmit={save}><fieldset disabled={busy || uploading || !editable}><label>Headline<input required maxLength={255} value={title} onChange={e => setTitle(e.target.value)} placeholder="Give your story a clear headline" /></label><label>Category<select aria-label="Category" required value={category} onChange={e => setCategory(e.target.value)}><option value="">Select a category</option>{categories.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>{editable && <div className="nd-create-category"><button type="button" onClick={() => setAddingCategory(!addingCategory)}>+ Add category</button>{addingCategory && <div className="nd-actions"><label>New category name<input maxLength={100} value={newCategoryName} onChange={event => setNewCategoryName(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); void addCategoryToStory() } }} /></label><button type="button" disabled={!newCategoryName.trim() || busy} onClick={() => void addCategoryToStory()}>Create category</button><button type="button" onClick={() => setAddingCategory(false)}>Cancel</button></div>}</div>}<FeaturedImage image={featuredImage} link={featuredLink} onLink={setFeaturedLink} alt={featuredAlt} caption={featuredCaption} editable={!!editable} onImage={setFeaturedImage} onAlt={setFeaturedAlt} onCaption={setFeaturedCaption} onBusy={setUploading} /><div><p className="nd-field-label">Story</p><RichTextEditor key={selected?.id || 'new'} value={content} editable={!!editable} disabled={busy || uploading} onChange={setContent} onBusy={setUploading} /></div></fieldset>
                {!categories.length && <p>Add a category above before saving your story.</p>}
                {selected?.feedback && <blockquote><strong>Editor feedback</strong><p>{selected.feedback}</p></blockquote>}
                <div className="nd-actions">{editable && <button className="nd-primary" disabled={busy || uploading || !categories.length}>Save {selected ? 'changes' : 'draft'}</button>}{mode === 'writer' && ownEditable && <>{!ownLive && <button type="button" disabled={busy || uploading || !!dirty} onClick={() => transition('submit')}>Submit to editor</button>}{ownLive && <button type="button" disabled={busy || uploading || !!dirty} onClick={() => { const hide = selected?.is_active !== false; if (!hide || window.confirm('Hide this story from readers? You can show it again at any time.')) void mutate(() => api(`/api/news/stories/${selected?.id}/`, 'PATCH', { is_active: !hide }), hide ? 'Story hidden from readers.' : 'Story is visible to readers again.') }}>{selected?.is_active === false ? 'Show to readers' : 'Hide from readers'}</button>}<button className="nd-danger" type="button" disabled={busy || uploading} onClick={() => setDeleting(true)}>Delete</button></>}</div>
              </form>}
              {dirty && <p className="nd-hint">Save changes before submitting or making a review decision.</p>}
              {deleting && <div className="nd-confirm"><p>Delete this story permanently?{ownLive ? ' It will be removed from the public site.' : ''}</p><button className="nd-danger" disabled={busy || uploading} onClick={() => void mutate(() => api(`/api/news/stories/${selected?.id}/`, 'DELETE'), 'Story deleted.')}>Confirm delete</button><button onClick={() => setDeleting(false)}>Keep story</button></div>}
              {reviewable && <div className="nd-review"><h3>Make your editorial decision</h3><p className="nd-hint">Save any story edits first. Approve the reporting or return it to the writer with clear, actionable feedback.</p><label>Feedback (required for rejection)<textarea rows={3} value={feedback} onChange={e => setFeedback(e.target.value)} /></label><div className="nd-actions"><button className="nd-primary" disabled={busy || uploading || !!dirty} onClick={() => transition('approve')}>Approve story</button><button className="nd-danger" disabled={busy || uploading || !!dirty || !feedback.trim()} onClick={() => transition('reject')}>Reject with feedback</button></div></div>}
              {mode === 'editor' && selected?.status === 'approved' && <button className="nd-primary" disabled={busy || uploading} onClick={() => transition('publish')}>Publish approved story</button>}
            </section>}
            {!composing && tab === 'stories' && mode === 'writer' && <NewsContentManager stories={scoped} categories={categories} mode={mode} filter={filter} onFilter={setFilter} search={search} onSearch={setSearch} onOpen={story => open(stories.find(item => item.id === story.id)!)} onCreate={() => open(null)} disabled={busy || uploading} />}
            {!composing && tab === 'stories' && mode === 'editor' && <EditorDesk stories={scoped} categories={categories} filter={filter} onFilter={setFilter} search={search} onSearch={setSearch} onOpen={story => open(stories.find(item => item.id === story.id)!)} disabled={busy || uploading} />}
          </> : <section className="nd-panel"><h2>{mode === 'editor' ? 'Manage categories' : 'News categories'}</h2><p>Keep stories organised by subject.</p>{<form className="nd-category-form" onSubmit={e => { e.preventDefault(); void mutate(async () => { await api(categoryId ? `/api/news/categories/${categoryId}/` : '/api/news/categories/', categoryId ? 'PATCH' : 'POST', { name: categoryName }); setCategoryName(''); setCategoryId(null) }, 'Category saved.') }}><label>Category name<input required maxLength={100} value={categoryName} onChange={e => setCategoryName(e.target.value)} placeholder="e.g. Courts" /></label><button className="nd-primary" disabled={busy || uploading}>{categoryId ? 'Save category' : 'Add category'}</button>{categoryId && <button type="button" onClick={() => { setCategoryId(null); setCategoryName('') }}>Cancel</button>}</form>}{!categories.length && <p>No categories yet.</p>}<ul className="nd-categories">{categories.map(item => <li key={item.id}><strong>{item.name}</strong>{mode === 'editor' && <div><button disabled={busy || uploading} onClick={() => { setCategoryId(item.id); setCategoryName(item.name) }}>Rename</button><button className="nd-danger" disabled={busy || uploading} onClick={() => { if (window.confirm(`Delete category “${item.name}”?`)) void mutate(() => api(`/api/news/categories/${item.id}/`, 'DELETE'), 'Category deleted.') }}>Delete</button></div>}</li>)}</ul></section>}
        </>}
      </>}
  </DashboardLayout>
}
