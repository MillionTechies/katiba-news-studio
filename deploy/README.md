# Production: studio.katibanews.co.ke

The studio runs on the A Million Techies server, next to Community
(`community.amilliontechies.com`) and the identity server (`auth.amilliontechies.com`),
behind the same Caddy and set up the same way. The Katiba backend stays on CodePinion.

| File | What it is |
| --- | --- |
| `docker-compose.yml` | One container, `katiba-studio-web`. Nothing published on the host |
| `web.Dockerfile` | The Vite build, served by `server.mjs` (Node 22) |
| `Caddyfile.snippet` | The site block for the server's Caddy |
| `.env.example` | Settings; copy to `.env` on the server |
| `deploy.sh` | Pull, build, restart, check |

## How it fits together

```
browser ─► studio.katibanews.co.ke ─► Caddy ─► katiba-studio-web (server.mjs)
                                                 ├─ pages: the React build
                                                 └─ /api /admin /media /static ─► BACKEND_URL (Django on CodePinion)
```

- Caddy reaches the studio over the shared Docker network `PROXY_NETWORK`. The service is
  named `katiba-studio-…` because that network is shared with other projects.
- The studio keeps no data: no database, no volume, no backups. Everything lives in the
  backend.

## First deploy

1. **DNS**: `katibanews.co.ke` is on Cloudflare. Add an A record `studio` pointing at the
   server's IP (the one `community.amilliontechies.com` uses), set to DNS only (grey
   cloud), so Caddy can get the certificate. An A record, not a CNAME: the server is
   addressed by IP. The studio needs no API hostname; it forwards API calls itself.
2. **Checkout** (as the user that owns `/var/www/projects`, e.g. `dev`):
   ```bash
   cd /var/www/projects
   git clone https://github.com/MillionTechies/katiba-news-studio.git
   cd katiba-news-studio && git switch main
   cp deploy/.env.example deploy/.env && chmod 600 deploy/.env
   ```
   Check `deploy/.env`: `BACKEND_URL` is already the backend app's CodePinion address;
   change it only if the backend moves. `PROXY_NETWORK` is the same as in Community's `.env`.
   The repository is public, so the HTTPS clone needs no key and `git pull` works without
   a prompt. If it is ever made private, give the server read access with a deploy key
   (repository Settings > Deploy keys, write access off) and switch the checkout to
   `git@github.com:MillionTechies/katiba-news-studio.git` with `git remote set-url origin`.
3. **Backend**: on the backend app's Variables tab on CodePinion, add
   `https://studio.katibanews.co.ke` to `CSRF_TRUSTED_ORIGINS` and redeploy it. Django
   admin forms are posted from the studio.
4. **Start**: `deploy/deploy.sh --no-pull`. It builds and starts the studio, and its last
   check fails until step 5 is done; that is expected the first time.
5. **Caddy**: add `deploy/Caddyfile.snippet` to the server's Caddyfile and reload Caddy.
   Then run `deploy/deploy.sh --no-pull` again: every check should pass.

## Automatic deploys

Every merge into `main` runs `.github/workflows/deploy.yml`, which runs `deploy.sh` on the
server and then checks the site and the backend through it. GitHub signs in with its own
SSH key, which the server only lets run `deploy.sh`.

1. On the server, as the checkout's owner:
   ```bash
   ssh-keygen -t ed25519 -N '' -C github-actions-katiba-studio -f ~/.ssh/github-katiba-studio
   echo "command=\"/var/www/projects/katiba-news-studio/deploy/deploy.sh\",restrict $(cat ~/.ssh/github-katiba-studio.pub)" >> ~/.ssh/authorized_keys
   cat ~/.ssh/github-katiba-studio      # copy into the DEPLOY_SSH_KEY secret, then:
   rm ~/.ssh/github-katiba-studio ~/.ssh/github-katiba-studio.pub
   ```
2. In GitHub (katiba-news-studio), **Settings → Secrets and variables → Actions**: secrets
   `DEPLOY_SSH_KEY` and `DEPLOY_KNOWN_HOSTS`; variables `DEPLOY_HOST` and `DEPLOY_USER`.
   `DEPLOY_KNOWN_HOSTS`, `DEPLOY_HOST` and `DEPLOY_USER` are the same as amt-community's.

To stop automatic deploys, remove the `command=...` line from `~/.ssh/authorized_keys`.

## Day to day

```bash
cd /var/www/projects/katiba-news-studio/deploy
docker compose ps                                   # what is running
docker compose logs -f --tail 100 katiba-studio-web
./deploy.sh --no-pull                               # rebuild and restart this checkout
```
