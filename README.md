# Katiba News Studio

The staff side of Katiba News: sign-in, sign-up, password recovery, the writer and editor
workspaces, and newsroom account management. It runs at **studio.katibanews.co.ke**.

Readers use the public paper, [`katiba-news-fe`](../katiba-news-fe), at katibanews.co.ke. Both
apps talk to the same backend, [`katiba-news-be`](../katiba-news-be); the studio needs no
backend changes of its own.

| | Public paper (`katiba-news-fe`) | Studio (this app) |
| --- | --- | --- |
| Domain | `katibanews.co.ke` | `studio.katibanews.co.ke` |
| Who | Readers, no account | Writers, editors, newsroom admins |
| Local URL | `http://localhost:5173` | `http://localhost:5174` |

## Stack

React 19, TypeScript, Vite, Tiptap (story editor), lucide-react icons, and a small Express
server for production. Node 22.12 or newer.

## Local development

Start the backend first (see its README), then:

```bash
npm install
npm run dev        # http://localhost:5174
```

The Vite dev server forwards `/api`, `/admin`, `/media` and `/static` to Django at
`BACKEND_URL` (default `http://127.0.0.1:8000`).

## Pages

| Path | Page |
| --- | --- |
| `/`, `/workspace` | Choose writer or editor sign-in |
| `/writer/login`, `/editor/login` | Sign-in for writers and editors |
| `/writer/apply`, `/editor/apply` | Sign up; the account works straight away |
| `/administration/login` | Newsroom administrator sign-in (not linked anywhere) |
| `/workspace/admin` | Manage writer and editor accounts |
| `/author/complete-profile` | First-time writer profile |
| `/author/dashboard[/<tab>]` | Writer dashboard: articles, blogs, analytics, media, comments, settings, profile |
| `/news/dashboard[/...]` | Newsroom: stories (writers) or review desk (`/news/dashboard/editor`) |
| `/reset-password` | Password recovery |
| `/admin/` | Django administration (served by the backend) |

These are the same paths the public app used before the split, so links in emails and
bookmarks keep working once the public app redirects them here. Old shortcuts (`/editor`,
`/administration`) still lead to their sign-in pages. The backend decides what each account
may do; an unlisted URL is never the only protection.

## How it talks to the backend

The code only uses relative paths (`/api/news/`, `/media/...`), so the browser talks to a
single origin: no CORS, and sign-in tokens stay in this site's `sessionStorage`.

| Path prefix | Goes to | Why |
| --- | --- | --- |
| `/api/` | Django | REST API |
| `/admin/` | Django | Django administration |
| `/media/` | Django | Uploaded images, with access checks |
| `/static/` | Django | Admin and API-docs assets |
| anything else | this app | Pages; unknown paths render `index.html` |

In development `vite.config.ts` does the forwarding; in production `server.mjs` does. Keep
the two path lists in step.

## Configuration

| Variable | Where | Purpose |
| --- | --- | --- |
| `BACKEND_URL` | runtime (`npm start`) and dev server | The Django app's base URL, no trailing slash. Required in production. |
| `PORT` | runtime | Port to listen on (default 8080). |
| `VITE_PUBLIC_SITE_URL` | build time | The public paper, for "Back to Katiba News" links. Defaults to `https://katibanews.co.ke` (`http://localhost:5173` in dev). |

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server on port 5174 |
| `npm run lint` | ESLint |
| `npm run build` | Type-check, then build to `dist/` |
| `npm start` | Production server: serves `dist/`, forwards backend paths |

## CI/CD

| Workflow | Runs on | What it does |
| --- | --- | --- |
| [`ci.yml`](.github/workflows/ci.yml) | Every pull request and branch push | Lint, type-check and build, tests (when there are any), `npm audit` (high and above), then builds the production image and smoke-tests it |
| [`deploy.yml`](.github/workflows/deploy.yml) | Every merge into `main` | Runs CI; if it passes, deploys to the server and checks the live site |

A failing check on `main` stops the deploy, and the site keeps running the last good
version.

## Deploying

Production runs in Docker on the A Million Techies server, behind the same Caddy as
Community, and every merge into `main` deploys it. [`deploy/README.md`](deploy/README.md)
covers the first deploy and automatic deploys.

### On CodePinion instead

The app can also run as its own CodePinion **hosted app**, separate from the public paper:

1. Create the app (Buildpack). It runs `npm ci`, `npm run build`, then `npm start`.
2. Variables: `BACKEND_URL=https://api.katibanews.co.ke`.
3. Domains: add `studio.katibanews.co.ke`, create the records shown, verify, then **deploy
   again** (a verified domain is not live until the next deploy).
4. On the **backend** app's Variables tab, add `https://studio.katibanews.co.ke` to
   `CSRF_TRUSTED_ORIGINS` and redeploy it; Django admin forms are posted from the studio.
   `PUBLIC_SITE_URL` stays as it is.

`GET /healthz` returns `ok` without contacting the backend. Every page response carries
`X-Robots-Tag: noindex`, and `robots.txt` disallows everything: the studio is not for search
engines.

## Troubleshooting

| Symptom | Cause and fix |
| --- | --- |
| Deploy fails: `BACKEND_URL is not set` | Add `BACKEND_URL` and redeploy. |
| API calls return 502 | `server.mjs` could not reach the backend; check `BACKEND_URL` and the backend's logs. |
| Django admin: "CSRF verification failed" | Add `https://studio.katibanews.co.ke` to the backend's `CSRF_TRUSTED_ORIGINS`. |
| Port 5174 already in use locally | Another studio dev server is running; stop it (the port is fixed so links stay predictable). |
