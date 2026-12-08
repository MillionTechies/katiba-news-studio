// Production server for the Katiba News studio, studio.katibanews.co.ke (`npm start`).
//
// It serves the Vite build in dist/ and forwards the backend's paths to Django, so the
// browser only ever talks to one origin. That is what the frontend code assumes: every
// request uses a relative path such as /api/news/, exactly like the Vite dev proxy in
// vite.config.ts. Keep BACKEND_PATHS here and the proxy list in vite.config.ts in step.
//
// Environment:
//   PORT         port to listen on (CodePinion sets it; defaults to 8080)
//   BACKEND_URL  the Django app's base URL, e.g. https://api.katibanews.co.ke
//
// The studio is for staff only, so every response asks search engines not to index it.
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import express from 'express'
import { createProxyMiddleware } from 'http-proxy-middleware'

const here = path.dirname(fileURLToPath(import.meta.url))
const dist = path.join(here, 'dist')
const indexHtml = path.join(dist, 'index.html')
const port = Number(process.env.PORT) || 8080
const backendUrl = (process.env.BACKEND_URL || '').trim().replace(/\/+$/, '')

/** Paths owned by Django: the API, its admin, uploaded media and the admin's static files. */
const BACKEND_PATHS = ['/api', '/admin', '/media', '/static']

if (!backendUrl) {
  console.error('BACKEND_URL is not set: set it to the backend app URL (see README.md).')
  process.exit(1)
}
if (!existsSync(indexHtml)) {
  console.error('dist/index.html is missing: run `npm run build` before `npm start`.')
  process.exit(1)
}

const app = express()
app.disable('x-powered-by')
// CodePinion terminates HTTPS in front of the app; trust its forwarded headers.
app.set('trust proxy', true)

// Liveness check that does not depend on the backend being up.
app.get('/healthz', (_req, res) => res.type('text').send('ok'))

app.use(
  createProxyMiddleware({
    target: backendUrl,
    changeOrigin: true, // Django checks Host against its own ALLOWED_HOSTS
    // No xfwd: the backend's own HTTPS front end sets X-Forwarded-Proto for this hop, and
    // appending ours ("https,http") would break Django's SECURE_PROXY_SSL_HEADER check.
    // Whole path segments only: /admin/ goes to Django, /administration/login stays here.
    pathFilter: (pathname) => BACKEND_PATHS.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)),
    proxyTimeout: 60_000,
    on: {
      error(error, _req, res) {
        console.error('Backend request failed:', error.message)
        if ('headersSent' in res && !res.headersSent) {
          res.writeHead(502, { 'Content-Type': 'application/json' })
          res.end(JSON.stringify({ detail: 'The newsroom service is unavailable. Please try again shortly.' }))
        }
      },
    },
  }),
)

app.use((_req, res, next) => {
  res.set({
    'X-Robots-Tag': 'noindex, nofollow',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'same-origin',
    'X-Frame-Options': 'DENY',
  })
  next()
})

// Vite fingerprints everything in /assets, so those files can be cached for a year.
app.use(
  '/assets',
  express.static(path.join(dist, 'assets'), { immutable: true, maxAge: '1y', fallthrough: false }),
)
app.get('/robots.txt', (_req, res) => res.type('text').send('User-agent: *\nDisallow: /\n'))
app.use(express.static(dist, { index: false, maxAge: '1h' }))

// Client-side routes (/, /writer/login, /author/dashboard, ...) all render index.html.
// It is never cached, so a new deploy reaches staff on their next visit.
app.get('/{*path}', (_req, res) => {
  res.set('Cache-Control', 'no-cache')
  res.sendFile(indexHtml)
})

app.listen(port, () => {
  console.log(`Katiba News studio on :${port}, backend ${backendUrl}`)
})
