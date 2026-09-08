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

This repo uses **pnpm workspaces** (not npm/yarn). Install pnpm first if you
don't have it — via [Corepack](https://pnpm.io/installation#using-corepack)
(bundled with Node 16.13+): `corepack enable && corepack prepare pnpm@11.9.0 --activate`.

```bash
pnpm install
pnpm deploy-commands   # one-time / whenever commands change — registers to GUILD_ID
pnpm dev                # runs the bot and the Astro dev server together
```

`pnpm dev` needs `bot/.env` and `dashboard/.env` in place first (copy from
the `.env.example` files in each workspace).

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
both verified over the published port, and `bot/src/deploy-commands.js`
confirmed reachable/loadable inside the built image). If you're picking
this repo up in an environment with no Docker daemon available, that
verification can't be repeated there — check `docker version` first.

Internally the image uses [pnpm](https://pnpm.io) (provisioned via
Corepack, already bundled in `node:22-alpine`) rather than npm — see the
comments in `Dockerfile` for why the build stage copies source before
running `pnpm install` and uses `pnpm deploy --prod --legacy` to produce a
self-contained, prod-only `bot/` for the runtime stage.

## CI

`.github/workflows/docker-publish.yml` builds a multi-arch (amd64 + arm64)
image on every push to `main` via `docker/setup-qemu-action` +
`docker/setup-buildx-action`, and pushes to `ghcr.io/rem1706/rem1706bot`
tagged `latest` and the short commit SHA, authenticated with the built-in
`secrets.GITHUB_TOKEN`.

## Deployment (CasaOS on Pi 4B, user `raffa`)

Both the repo and the image are private, so CasaOS's App Store "Install a
customized app" YAML-paste flow **doesn't work** here — it can't
authenticate to a private registry or fetch an icon from a private repo, and
it doesn't add `x-casaos` labels for this deployment. Use plain
`docker compose` from a shell on the Pi instead. CasaOS ships Docker and the
`docker compose` (v2) plugin out of the box, so no extra install is needed
for either.

### Prerequisites

- A shell on the Pi. Either:
  - SSH: `ssh raffa@<pi-ip>` (enable SSH on the Pi first if you haven't —
    Raspberry Pi OS: `sudo raspi-config` → Interface Options → SSH), or
  - CasaOS's built-in web **Terminal** app (open the CasaOS dashboard in a
    browser → Terminal icon) if you'd rather not enable SSH.
- Confirm Docker Compose v2 is present: `docker compose version` (CasaOS
  bundles this; if it's missing you're likely not actually on CasaOS's
  Docker install — don't fall back to the legacy standalone `docker-compose`
  binary, the compose file here targets v2 syntax).
- A GitHub account with access to the private `rem1706Bot` repo and its
  `ghcr.io/rem1706/rem1706bot` package (or with rights to create the PAT
  below).
- Pick a directory for the deployment, e.g. `~/apps/rem1706bot`, and
  `mkdir -p ~/apps/rem1706bot && cd ~/apps/rem1706bot` — everything below
  assumes you're in that directory.

### Step 1 — registry auth (one-time)

```bash
docker login ghcr.io -u <your-github-username>
```

You'll be prompted for a password — use a GitHub Personal Access Token
(classic) with the `read:packages` scope, **not** your GitHub password.
Create one at GitHub → Settings → Developer settings → Personal access
tokens → Tokens (classic) → Generate new token → check `read:packages` →
Generate. Copy it immediately (GitHub only shows it once) and paste it as
the password when `docker login` asks.

Skip this step if the Pi is already logged in to `ghcr.io` from another
private image deployed the same way — check with `cat ~/.docker/config.json`
and look for a `ghcr.io` entry.

### Step 2 — get `docker-compose.yml` onto the Pi

Simplest option: copy just `docker-compose.yml` into
`~/apps/rem1706bot/` from your machine, no git needed:

```bash
scp docker-compose.yml raffa@<pi-ip>:~/apps/rem1706bot/
```

If you'd rather clone the whole repo (e.g. to track changes with `git
pull` later), clone it directly into that directory instead and skip the
`scp` above — either:
- SSH: `git clone git@github.com:<you>/rem1706Bot.git .` (requires an SSH
  key added to your GitHub account — generate one on the Pi with
  `ssh-keygen -t ed25519` if needed, then add the public key under GitHub →
  Settings → SSH and GPG keys), or
- HTTPS + PAT: `git clone https://github.com/<you>/rem1706Bot.git .` and
  enter a PAT with `repo` scope when prompted for the password (can be the
  same PAT from Step 1 if it also has `repo` scope, or a separate one).

### Step 3 — configure environment

Still in `~/apps/rem1706bot/`:

```bash
cp .env.example .env
nano .env   # or vim/vi — fill in at minimum DISCORD_TOKEN
```

At minimum set `DISCORD_TOKEN`. Set `CLIENT_ID` and `GUILD_ID` too now if
you're about to run Step 5 (you can also add them later and re-run
`docker compose up -d` to pick them up). Leave `API_PORT` and
`DASHBOARD_PORT` at their defaults unless something else on the Pi already
uses port `4321`.

### Step 4 — pull and start

```bash
docker compose pull && docker compose up -d
```

`docker compose pull` is the step that needs Step 1's registry auth — if it
fails with a 401/403, re-check `docker login ghcr.io`.

### Step 5 — register slash commands (one-time)

With `CLIENT_ID` and `GUILD_ID` filled in `.env` (from Step 3):

```bash
docker exec rem1706bot node bot/src/deploy-commands.js
```

You should see `[deploy-commands] registering 1 command(s)...` followed by
`[deploy-commands] done`. Re-run this any time you add or change a slash
command in `bot/src/commands/` and rebuild/redeploy the image — it isn't run
automatically on every boot.

### Step 6 — verify

```bash
docker compose ps                # should show rem1706bot as "running"/"healthy"
docker compose logs -f            # ctrl-c to stop tailing
```

You should see `[api] listening on http://0.0.0.0:3001` and
`[bot] logged in as <YourBot>#0000` in the logs. You can also see the
container in the CasaOS dashboard itself under its **Docker** / container
management view (it won't have a CasaOS app icon or store entry since it
wasn't installed through the App Store, but it shows up as a running
container like any other).

Finally, open `http://<pi-ip>:<DASHBOARD_PORT>` (default `4321`) in a
browser on the same network — you should see the status card showing
Online, uptime, latency, and guild count.

### Step 7 — updating

Whenever a new image is pushed to `ghcr.io/rem1706/rem1706bot:latest` (i.e.
after every push to `main`):

```bash
cd ~/apps/rem1706bot
git pull   # only if you cloned the repo here instead of just copying the compose file
docker compose pull && docker compose up -d
```

`docker compose up -d` only recreates the container if the pulled image
actually changed, so this is safe to run repeatedly.

### Troubleshooting

- **`docker compose pull` → 401/403 unauthorized**: your `ghcr.io` login
  expired or the PAT lacks `read:packages`. Re-run `docker login ghcr.io`
  with a fresh PAT.
- **Dashboard unreachable at `http://<pi-ip>:<DASHBOARD_PORT>`**: check
  `docker compose ps` shows the container running (not restarting/exited);
  check `docker compose logs` for a crash; confirm no other service on the
  Pi (including CasaOS itself) already binds that port — change
  `DASHBOARD_PORT` in `.env` and `docker compose up -d` again if so.
  `curl http://localhost:<DASHBOARD_PORT>/api/status` directly on the Pi
  first, to rule out a network/firewall issue between your browser and the
  Pi.
- **Bot shows offline in Discord / logs show `TokenInvalid`**: `DISCORD_TOKEN`
  in `.env` is wrong or was reset in the Developer Portal since — get a
  fresh token and `docker compose up -d` again.
- **`docker exec rem1706bot ...` says "No such container"**: the container
  name comes from `container_name: rem1706bot` in `docker-compose.yml` —
  confirm it wasn't changed, and that `docker compose up -d` actually
  succeeded (`docker compose ps`).
- **Wrong architecture / "exec format error"**: shouldn't happen — the CI
  workflow publishes a multi-arch (amd64+arm64) manifest and Docker on the
  Pi will pull the arm64 variant automatically — but if it does, confirm
  `docker version` on the Pi reports `linux/arm64` under `Server → Arch`.

### Removing it

```bash
docker compose down       # stops and removes the container
docker rmi ghcr.io/rem1706/rem1706bot:latest   # optional: also remove the image
```

## Known limitation / TODO

The dashboard page has **no authentication**. This is acceptable for a
private home-network deployment where the port isn't exposed to the
internet, but it must not be exposed publicly as-is. Add auth (even
something simple like HTTP basic auth in front of it) before doing so.
