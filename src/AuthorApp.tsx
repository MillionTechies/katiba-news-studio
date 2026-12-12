import { lazy, Suspense, useEffect, useState } from 'react'
import { AuthLayout } from './auth/AuthLayout'
import ProfileForm from './features/profile/ProfileForm'
import './App.css'
const AuthorDashboard = lazy(() => import('./features/dashboard/AuthorDashboard'))

type Role = 'Author'
type View = 'onboarding' | 'dashboard'

type Session = {
  username: string
  role: Role
  access: string
  refresh?: string
}

/* -------------------------------------------------------------------------- */
/* Session and routing helpers                                                */
/* -------------------------------------------------------------------------- */

function readSession(): Session | null {
  try {
    const raw = sessionStorage.getItem('katibaUserSession')

    if (!raw) return null

    const session = JSON.parse(raw) as Partial<Session>

    if (
      typeof session.username === 'string' &&
      session.username.trim().length > 0 &&
      session.role === 'Author' &&
      typeof session.access === 'string' &&
      session.access.length > 0
    ) {
      return session as Session
    }
  } catch (error) {
    console.error('Could not read saved session:', error)
  }

  return null
}

function pathToView(path: string): View {
  const normalizedPath = path.replace(/\/+$/, '') || '/'

  switch (normalizedPath) {
    case '/author/complete-profile':
      return 'onboarding'

    case '/author/dashboard':
    case '/author/dashboard/article':
    case '/author/dashboard/articles':
    case '/author/dashboard/blogs':
    case '/author/dashboard/events':
    case '/author/dashboard/news':
    case '/author/dashboard/analytics':
    case '/author/dashboard/media':
    case '/author/dashboard/comments':
    case '/author/dashboard/settings':
    case '/author/dashboard/profile':
    case '/features/dashboard/AuthorDashboard':
    case '/features/dashboard/authorDashboard':
    default:
      return 'dashboard'
  }
}

/* -------------------------------------------------------------------------- */
/* Main application                                                           */
/* -------------------------------------------------------------------------- */

function App() {
  const [view, setView] = useState<View>(() =>
    pathToView(window.location.pathname),
  )

  /* Browser Back and Forward support. */
  useEffect(() => {
    function handlePopState() {
      const path = window.location.pathname
      const nextView = pathToView(path)

      if (!readSession()) {
        sessionStorage.removeItem('katibaUserSession')
        window.location.replace('/workspace')
        return
      }

      setView(nextView)
    }

    window.addEventListener('popstate', handlePopState)

    return () => {
      window.removeEventListener('popstate', handlePopState)
    }
  }, [])

  /* Synchronize protected navigation with the session stored by sign-in. */
  useEffect(() => {
    let active = true
    queueMicrotask(() => {
      if (!active) return
      const session = readSession()
      if (!session || session.role !== 'Author') {
        sessionStorage.removeItem('katibaUserSession')

        window.location.replace('/workspace')
      }
    })
    return () => { active = false }
  }, [view])

  /* ------------------------------------------------------------------------ */
  /* Sign out                                                                 */
  /* ------------------------------------------------------------------------ */

  /* ------------------------------------------------------------------------ */
  /* Author dashboard                                                         */
  /* ------------------------------------------------------------------------ */

  if (view === 'dashboard') {
    const session = readSession()

    if (!session) {
      return (
        <main className="author-journey-page">
          <section className="journey-body">
            <h1>Please sign in</h1>

            <p>
              Your session may have expired. Sign in to access
              your author dashboard.
            </p>

            <button
              type="button"
              className="account-submit"
              onClick={() => window.location.assign('/workspace')}
            >
              Sign in
            </button>
          </section>
        </main>
      )
    }

    return <Suspense fallback={<main className="workspace-loading" role="status">Loading workspace…</main>}><AuthorDashboard /></Suspense>
  }

  /* ------------------------------------------------------------------------ */
  /* Six-step author onboarding                                               */
  /* ------------------------------------------------------------------------ */

  return (
    <AuthLayout wide title="Set up your profile" subtitle="Takes about a minute. Editors see this alongside your stories.">
      <div className="auth-form"><ProfileForm mode="onboarding" /></div>
    </AuthLayout>
  )
}

export default App
