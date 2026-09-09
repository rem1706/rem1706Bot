# syntax=docker/dockerfile:1
#
# Single-image build: the bot's Express app also serves the dashboard's
# built static files in production, so one process/one port serves both.
# Tradeoff: the bot and dashboard release together and cannot be scaled
# independently. That's an acceptable simplification for a single-container
# home deployment, but keep it in mind if this ever needs to grow.
#
# node:22-alpine is a multi-arch manifest (amd64 + arm64). pnpm is
# provisioned via corepack, which ships with node:22-alpine, so no extra
# package manager install step is needed.
#
# --platform=$BUILDPLATFORM below (base/build/bot-deploy) is load-bearing,
# not optional: `pnpm install` and `astro build` (dashboard) pull in native
# binaries (sharp, esbuild). Under a multi-platform buildx build, a stage
# with no --platform pin runs once per --platform target, so the arm64
# target would run that native-binary install under QEMU user-mode
# emulation — which crashes on them ("qemu: uncaught target signal 4
# (Illegal instruction)") and previously hung the install step until the
# CI job's 6-hour timeout killed it. Pinning these stages to $BUILDPLATFORM
# forces them to always run natively on the builder, regardless of which
# target platform(s) are requested, and since the dashboard's build output
# is static HTML/JS/CSS with no arch dependence, building it only once
# (rather than once per target) is also strictly correct, not just faster.
# Do not remove this pinning to "simplify" the Dockerfile — that reopens
# the QEMU crash / 6-hour-hang failure mode.
#
# The bot workspace (discord.js + dotenv + express) has zero native/compiled
# dependencies (verified with `pnpm ls -r --prod`), so bot-deploy is safe to
# pin to $BUILDPLATFORM too — it just repackages already-built JS.
#
# Only the final runtime stage below is left unpinned (true multi-platform):
# it does nothing but COPY prebuilt files into a fresh node:22-alpine, so it
# needs to actually exist per target platform for the pushed manifest to
# cover both linux/amd64 and linux/arm64.

FROM --platform=$BUILDPLATFORM node:22-alpine AS base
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

# Deliberately NOT pinned to $BUILDPLATFORM — this is the shipped runtime
# image and must be built per target platform (see comment block above).
FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
# Container is only reachable via the published port, so the API must bind
# to all interfaces here (local dev keeps the safer 127.0.0.1 default).
ENV API_HOST=0.0.0.0

COPY --from=bot-deploy /prod/bot ./bot
COPY --from=build /app/dashboard/dist ./dashboard/dist

# docker-cli + the compose plugin let the self-update feature (bot/src/update.js)
# shell out to `docker compose pull`/`up -d` against the HOST's Docker daemon
# via the socket mounted in docker-compose.yml. This is only safe because
# those endpoints are gated behind ADMIN_PASSWORD (see api.js) -- do not wire
# them up without that guard.
RUN apk add --no-cache docker-cli docker-cli-compose

EXPOSE 3001
CMD ["node", "bot/src/index.js"]
