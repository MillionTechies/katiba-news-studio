import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './motion.css'
import './dashboard/styles/workspace-palette.css'
import './features/dashboard/writer-theme.css'
import AppRouter from './AppRouter'
import { currentPath } from './currentPath'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppRouter path={currentPath()} />
  </StrictMode>,
)
