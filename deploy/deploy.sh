#!/usr/bin/env bash
# Bring the server up to date with GitHub. Run it on the server after a merge to main:
#   /var/www/projects/katiba-news-studio/deploy/deploy.sh
#
# 1. git pull (fast-forward only), then restarts itself so the new copy of this
#    script is the one that runs
# 2. builds the studio image from this checkout
# 3. docker compose up -d, and waits until the studio is healthy
# 4. checks the public URL, an app route, and that the backend answers through it
#
# Options: --no-pull.
#
# GitHub Actions runs this after every merge to main (.github/workflows/deploy.yml),
# over an SSH key that can run nothing else.
set -euo pipefail

cd "$(dirname "$0")"

PULL=1
for arg in "$@"; do
  case "$arg" in
    --no-pull) PULL=0 ;;
    *) echo "Unknown option: $arg" >&2; exit 2 ;;
  esac
done

step() { printf '\n==> %s\n' "$*"; }
# The last NAME=value line in .env, without the quotes around the value if it has them.
env_value() {
  local value
  value="$(grep -E "^$1=" .env 2>/dev/null | tail -1 | cut -d= -f2- || true)"
  value="${value%\"}"; value="${value#\"}"
  value="${value%\'}"; value="${value#\'}"
  echo "$value"
}

[ -f .env ] || { echo ".env is missing: cp .env.example .env and fill it in." >&2; exit 1; }

# --- 1. Pull -----------------------------------------------------------------------
# Pulling can change this very file while bash is reading it, so pull first and
# then start again from the fresh copy.
if [ "$PULL" = 1 ] && [ -z "${KATIBA_DEPLOY_PULLED:-}" ]; then
  step "Pulling $(git rev-parse --abbrev-ref HEAD) from GitHub"
  git pull --ff-only
  KATIBA_DEPLOY_PULLED=1 exec bash "$PWD/$(basename "$0")" "$@"
fi
echo "Deploying $(git log -1 --format='%h %s')"

STUDIO_URL="$(env_value STUDIO_URL)"
STUDIO_URL="${STUDIO_URL:-https://studio.katibanews.co.ke}"

# --- 2. Build ----------------------------------------------------------------------
step "Building the studio"
docker compose build

# --- 3. Start ----------------------------------------------------------------------
step "Starting the studio"
docker compose up -d --remove-orphans

printf 'Waiting for the studio to be healthy'
healthy=0
for _ in $(seq 1 40); do
  web="$(docker inspect -f '{{.State.Health.Status}}' "$(docker compose ps -q katiba-studio-web)" 2>/dev/null || true)"
  [ "$web" = "healthy" ] && { healthy=1; break; }
  printf '.'
  sleep 3
done
echo
if [ "$healthy" = 0 ]; then
  echo "Not healthy after 2 minutes ($web). Logs: docker compose logs --tail 100" >&2
  exit 1
fi
echo "The studio is healthy."

# --- 4. Check ----------------------------------------------------------------------
step "Checking $STUDIO_URL"
# Ask this server's Caddy directly (--resolve), so a DNS cache on the server can't fail
# the check; the deploy workflow checks the public address from outside. curl answers
# 000 when it can't connect at all (Caddy not set up); keep going so the summary below
# says which address failed.
status() {
  local host="${1#https://}"
  host="${host%%/*}"
  curl -s -o /dev/null -w '%{http_code}' --max-time 15 --resolve "$host:443:127.0.0.1" "$1" || true
}
site="$(status "$STUDIO_URL/")"
page="$(status "$STUDIO_URL/writer/login")"
# A file Django serves, through server.mjs: 200 means BACKEND_URL works.
backend="$(status "$STUDIO_URL/static/admin/css/base.css")"
echo "studio:      $site"
echo "app routes:  $page (served by the app, expected 200)"
echo "backend:     $backend (Django static file through the studio, expected 200; 502 means BACKEND_URL is wrong)"
if [ "$site $page $backend" != "200 200 200" ]; then
  echo "Check failed. 000 means Caddy did not answer: check the Caddy site (Caddyfile.snippet)." >&2
  exit 1
fi

echo
echo "Done: $(git log -1 --format='%h %s')"
