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
# works unmodified.

FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY bot/package.json bot/package.json
COPY dashboard/package.json dashboard/package.json
RUN npm ci
COPY bot ./bot
COPY dashboard ./dashboard
RUN npm run build -w dashboard

FROM node:22-alpine AS bot-deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY bot/package.json bot/package.json
COPY dashboard/package.json dashboard/package.json
RUN npm ci --omit=dev --workspace=bot

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
# Container is only reachable via the published port, so the API must bind
# to all interfaces here (local dev keeps the safer 127.0.0.1 default).
ENV API_HOST=0.0.0.0

COPY --from=bot-deps /app/node_modules ./node_modules
COPY bot/package.json ./bot/package.json
COPY bot/src ./bot/src
COPY --from=build /app/dashboard/dist ./dashboard/dist

EXPOSE 3001
CMD ["node", "bot/src/index.js"]
