import { lazy, Suspense } from 'react'
import type { ReactNode } from 'react'
import NewsDashboardPage from './features/news/pages/NewsDashboardPage'
import Workspace, { StaffEntry, WorkspaceGate } from './auth/Workspace'
import NotFound from './auth/NotFound'

const AuthorApp = lazy(() => import('./AuthorApp'))
const Recovery = lazy(() => import('./auth/Recovery'))
const StaffApplication = lazy(() => import('./auth/StaffApplication'))
const Administrator = lazy(() => import('./features/admin/Administrator'))

function pageFor(path: string): ReactNode {
  switch (path) {
    case '/':
    case '/workspace': return <StaffEntry />
    case '/writer/apply': return <StaffApplication role="Writer" />
    case '/editor/apply': return <StaffApplication role="Editor" />
    case '/writer/login': return <Workspace role="Author" />
    case '/editor/login': return <Workspace role="Editor" />
    case '/administration/login': return <Workspace role="Administrator" />
    case '/workspace/admin': return <WorkspaceGate role="Administrator"><Administrator /></WorkspaceGate>
    case '/reset-password': return <Recovery />
  }
  if (/^\/news\/dashboard\/editor(?:\/|$)/.test(path)) {
    return <WorkspaceGate role="Editor"><NewsDashboardPage /></WorkspaceGate>
  }
  if (path.startsWith('/news/dashboard')) {
    return <WorkspaceGate role="Author"><NewsDashboardPage /></WorkspaceGate>
  }
  if (path.startsWith('/author/') || path.startsWith('/features/dashboard/')) {
    return <WorkspaceGate role="Author"><AuthorApp /></WorkspaceGate>
  }
  return <NotFound />
}

export default function AppRouter({ path }: { path: string }) {
  return (
    <Suspense fallback={<main className="workspace-loading" role="status">Loading…</main>}>
      {pageFor(path)}
    </Suspense>
  )
}
