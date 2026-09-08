# syntax=docker/dockerfile:1
#
# Single-image build: the bot's Express app also serves the dashboard's
# built static files in production, so one process/one port serves both.
# Tradeoff: the bot and dashboard release together and cannot be scaled
# independently. That's an acceptable simplification for a single-container
# home deployment, but keep it in mind if this ever needs to grow.
#
# node:22-alpine is a multi-arch manifest (amd64 + arm64) — no --platform
# pinning here, so `docker buildx build --platform linux/amd64,linux/arm64`
# works unmodified. pnpm is provisioned via corepack, which ships with
# node:22-alpine, so no extra package manager install step is needed.

FROM node:22-alpine AS base
WORKDIR /app
RUN corepack enable

# Source is copied in full before install (rather than package.json-only +
# a later source COPY) because pnpm's node_modules is a tree of symlinks
# into a workspace-root virtual store — copying source in after install in
# a separate step breaks those links.
FROM base AS build
COPY . .
RUN pnpm install --frozen-lockfile
RUN pnpm --filter rem1706Bot-dashboard build

FROM build AS bot-deploy
# --legacy: this workspace has no cross-workspace ("injected") dependencies,
# so the simpler legacy deploy (self-contained prod-only node_modules) applies.
RUN pnpm --filter rem1706Bot-bot deploy --prod --legacy /prod/bot

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
# Container is only reachable via the published port, so the API must bind
# to all interfaces here (local dev keeps the safer 127.0.0.1 default).
ENV API_HOST=0.0.0.0

COPY --from=bot-deploy /prod/bot ./bot
COPY --from=build /app/dashboard/dist ./dashboard/dist

EXPOSE 3001
CMD ["node", "bot/src/index.js"]
