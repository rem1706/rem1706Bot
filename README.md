# rem1706Bot

A private Discord bot (discord.js v14) with a small companion status dashboard
(Astro + a React island), packaged as a single Docker image and deployed to a
self-hosted CasaOS instance on a Raspberry Pi 4B. Both the GitHub repo and
the built image are private.

Scope is intentionally minimal: one slash command (`/status`) and a
dashboard page that shows its result. No other commands, no auth.

## Naming note

The GitHub repo is `rem1706Bot`, but the Docker/GHCR image is
`ghcr.io/rem1706/rem1706bot` — all lowercase. This is a Docker/OCI
registry constraint (image names must be lowercase), **not a typo**. Don't
"fix" the casing to match the repo name; it will break the registry push.

## Repo layout

```
bot/               discord.js v14 bot + internal Express API
  src/
    commands/      one file per slash command ({ data, execute } exports)
    commandHandler.js
    api.js         GET /api/status, serves the dashboard's static build in prod
    config.js
    index.js       entry point
    deploy-commands.js
dashboard/         Astro site with a React status panel
  src/
    components/StatusPanel.tsx
    pages/index.astro
Dockerfile          multi-stage build, single image for both
docker-compose.yml
.github/workflows/docker-publish.yml
```

Adding a new slash command later only requires adding one file to
`bot/src/commands/` that exports `{ data, execute }` — the handler
auto-loads everything in that directory.

## Discord Developer Portal setup

1. Go to https://discord.com/developers/applications and create a new
   application.
2. Under **Bot**: click "Reset Token" to get your `DISCORD_TOKEN`, and make
   sure **Public Bot** is turned **OFF** (this bot is private).
3. Under **OAuth2 → General**: copy the **Client ID** — this is `CLIENT_ID`.
4. Get your `GUILD_ID`: in Discord, enable Developer Mode (User Settings →
   Advanced → Developer Mode), then right-click your target server and
   "Copy Server ID".

### Invite URL

Under **OAuth2 → URL Generator**, select scopes `bot` and
`applications.commands` (no special bot permissions are needed beyond
sending messages/replying to interactions). Open the generated URL and
invite the bot to your server.

## Environment variables

### `bot/.env` (local dev — copy from `bot/.env.example`)

| Variable        | Required | Default     | Notes                                |
|------------------|:--------:|-------------|---------------------------------------|
| `DISCORD_TOKEN`  | yes      | —           | bot token                              |
| `CLIENT_ID`      | for deploy-commands only | — | app's client ID                    |
| `GUILD_ID`       | for deploy-commands only | — | target guild for command registration |
| `API_PORT`       | no       | `3001`      | internal Express API port              |
| `API_HOST`       | no       | `127.0.0.1` | bind address (localhost by default)    |

### `dashboard/.env` (local dev — copy from `dashboard/.env.example`)

| Variable          | Required | Default                 | Notes                              |
|--------------------|:--------:|--------------------------|-------------------------------------|
| `PUBLIC_API_URL`   | no       | (relative `/api/status`) | bot API base URL; only needed in dev — see note below |
| `DASHBOARD_PORT`   | no       | `4321`                   | Astro dev server port               |

> `PUBLIC_API_URL` is inlined into the dashboard at build time by Astro, so
> it can't be set per-deployment via `.env` on the Pi (the image is built
> once, in CI). In production the same Express process serves both the API
> and the built dashboard from one origin, so the dashboard falls back to a
> relative `/api/status` request when `PUBLIC_API_URL` is unset — this works
> at any Pi IP. Only local dev, where `astro dev` and the bot run as two
> separate servers, needs `PUBLIC_API_URL` set.

## Local development

```bash
npm install
npm run deploy-commands   # one-time / whenever commands change — registers to GUILD_ID
npm run dev                # runs the bot and the Astro dev server together
```

`npm run dev` needs `bot/.env` and `dashboard/.env` in place first (copy
from the `.env.example` files in each workspace).

## Docker

Build:

```bash
docker build -t rem1706bot:local .
```

Run (dummy env vars, just to confirm it starts):

```bash
docker run -d --name rem1706bot-test -p 4321:3001 \
  -e DISCORD_TOKEN=your-real-or-dummy-token \
  rem1706bot:local
curl http://localhost:4321/api/status
```

This was built and run locally during development (`docker build` then
`docker run`, with the `/api/status` route and the dashboard's static HTML
both verified over the published port). If you're picking this repo up in
an environment with no Docker daemon available, that verification can't be
repeated there — check `docker version` first.

## CI

`.github/workflows/docker-publish.yml` builds a multi-arch (amd64 + arm64)
image on every push to `main` via `docker/setup-qemu-action` +
`docker/setup-buildx-action`, and pushes to `ghcr.io/rem1706/rem1706bot`
tagged `latest` and the short commit SHA, authenticated with the built-in
`secrets.GITHUB_TOKEN`.

## Deployment (CasaOS on Pi 4B, user `raffa`)

Both the repo and the image are private, so CasaOS's App Store "Install a
customized app" YAML-paste flow **doesn't work** here — it can't
authenticate to a private registry or fetch an icon from a private repo. Use
plain `docker compose` instead.

### 1. Registry auth (one-time)

On the Pi:

```bash
docker login ghcr.io -u <your-github-username>
```

You'll be prompted for a password — use a GitHub Personal Access Token
(classic) with the `read:packages` scope, not your GitHub password. Create
one at GitHub → Settings → Developer settings → Personal access tokens →
Tokens (classic) → Generate new token.

Skip this step if the Pi is already logged in to `ghcr.io` from another
private image deployed the same way.

### 2. Get `docker-compose.yml` onto the Pi

Simplest option: copy just `docker-compose.yml` to the Pi (e.g. `scp`), no
git needed.

If you'd rather clone the whole repo (e.g. to track changes with `git
pull`), either:
- SSH: `git clone git@github.com:<you>/rem1706Bot.git` (requires an SSH key
  added to your GitHub account), or
- HTTPS + PAT: `git clone https://github.com/<you>/rem1706Bot.git` and
  enter a PAT with `repo` scope when prompted for the password.

### 3. Configure environment

Next to `docker-compose.yml`:

```bash
cp .env.example .env
# edit .env, fill in at minimum DISCORD_TOKEN
```

### 4. Start it

```bash
docker compose pull && docker compose up -d
```

### 5. Register slash commands (one-time)

With `CLIENT_ID` and `GUILD_ID` filled in `.env`:

```bash
docker exec rem1706bot node bot/src/deploy-commands.js
```

### 6. Verify

```bash
docker compose ps
docker compose logs -f
```

Then open `http://<pi-ip>:<DASHBOARD_PORT>` (default `4321`) in a browser.

### 7. Updating

```bash
git pull   # only if you cloned the repo for docker-compose.yml
docker compose pull && docker compose up -d
```

## Known limitation / TODO

The dashboard page has **no authentication**. This is acceptable for a
private home-network deployment where the port isn't exposed to the
internet, but it must not be exposed publicly as-is. Add auth (even
something simple like HTTP basic auth in front of it) before doing so.
