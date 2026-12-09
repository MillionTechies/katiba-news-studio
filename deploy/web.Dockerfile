# The Katiba News studio: the Vite build, served by server.mjs, which also forwards the
# backend's paths (/api, /admin, /media, /static) to Django. Built with the repo root as
# context (deploy/docker-compose.yml).
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
# Vite bakes this into the bundle: the public paper, for "Back to Katiba News" links.
ARG VITE_PUBLIC_SITE_URL=https://katibanews.co.ke
ENV VITE_PUBLIC_SITE_URL=$VITE_PUBLIC_SITE_URL
RUN npm run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=8080
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force
COPY server.mjs ./
COPY --from=build /app/dist ./dist
USER node
EXPOSE 8080
CMD ["node", "server.mjs"]
