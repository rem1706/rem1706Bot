# rem1706Bot

A private Discord bot (discord.js v14) with a small companion status dashboard
(Astro + a React island), packaged as a single Docker image and deployed to a
self-hosted CasaOS instance on a Raspberry Pi 4B. Both the GitHub repo and
the built image are private.

Scope is intentionally minimal: a handful of slash commands
(`/status`, `/ping`, `/uptime`, `/help`, `/avatar`, `/roll`) and a
dashboard page showing live status, recent command activity, and the
guilds the bot is in. No auth on the dashboard.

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
docker-compose.yml   also doubles as the CasaOS "Install a customized app" source
casaos/icon.svg      app icon referenced by docker-compose.yml's x-casaos block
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
| `ADMIN_USER`     | no       | `admin`     | Basic Auth username for the dashboard's self-update feature |
| `ADMIN_PASSWORD` | no       | — (unset)   | Basic Auth password for self-update. **Leave unset to disable that feature entirely** — see [Self-update](#self-update-dashboard) below before setting it |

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

## Deployment (CasaOS)

**CasaOS's "Install a customized app" screen is a manual field-by-field
form, not a paste-a-full-YAML importer** — confirmed against a real install
screen on a live CasaOS instance. There's no "paste `docker-compose.yml`"
step; you fill in Docker Image, Tag, Title, Icon URL, Web UI, Port,
Environment Variables etc. one at a time, each with its own "+ Add" for
list fields (Port / Volumes / Environment Variables / Devices / Container
Command). `docker-compose.yml`'s `x-casaos` block (see the file) follows
CasaOS-AppStore's own documented schema and is harmless to keep — plain
`docker compose` ignores it, and it's what an actual App Store submission
would use — but it is **not** read by this manual form, so don't expect it
to pre-fill anything.

**This only works out of the box if both this GitHub repo and the
`ghcr.io/rem1706/rem1706bot` image are public** — CasaOS's "Install a
customized app" form has **no field for private-registry credentials** as
of this writing (checked — this is an open feature request upstream, not
something shipped), so it cannot authenticate to pull a private image at
all. If you're fine making the repo and image public, use **Method A**
below — it's the primary, recommended path and is fully generic (no
specific host, username, or directory). If you need to keep either
private, skip straight to **Method B**, the manual `docker compose`
fallback (which has no such restriction, since you authenticate yourself
with `docker login` there).

### Method A — CasaOS App Store "Install a customized app" (primary, requires a public repo + public image)

In CasaOS: **App Store → + → Install a customized app**. Fill in the form
with these values (verified field-by-field against a real CasaOS install
screen; exact field layout/wording can still vary by CasaOS version):

| Field | Value |
|---|---|
| Docker Image | `ghcr.io/rem1706/rem1706bot` |
| Tag | `latest` |
| Title | `rem1706Bot` |
| Icon URL | see note below |
| Web UI — protocol | `http://` |
| Web UI — host | leave blank (CasaOS substitutes the actual host address) |
| Web UI — port | `4321` (must match the host-side port you map below) |
| Web UI — path | `/` (default) |
| Network | `bridge` (default) |
| Port (+ Add) | container `3001` → host `4321` |
| Volumes | none needed for normal use — see [Self-update](#self-update-dashboard) if you want that optional feature, which needs three specific mounts |
| Environment Variables (+ Add) | `DISCORD_TOKEN` = your bot token (**required**); `CLIENT_ID`, `GUILD_ID` = optional now, only needed for the one-time slash-command registration in step 3 below; `ADMIN_PASSWORD` = leave blank unless enabling [Self-update](#self-update-dashboard) |
| Container Name | `rem1706bot` |
| Restart Policy | `unless-stopped` |
| Privileges | off (default) |
| Memory Limit / CPU Shares / everything else | leave at default unless your host is resource-constrained |

**Icon URL**: CasaOS may suggest a default guess like
`https://icon.casaos.io/main/all/rem1706bot.png` (its own icon catalog,
looked up by app name) — confirmed this 404s, since this app isn't in that
catalog. Once the repo is public, use
`https://cdn.jsdelivr.net/gh/rem1706/rem1706Bot@main/casaos/icon.svg`
(the icon committed at `casaos/icon.svg`) instead; otherwise leave the
field as-is and CasaOS will just show a generic/broken icon.

If port `4321` is already taken on your host, pick a different host port
in both the Port mapping and the Web UI port field — the container-side
port (`3001`) always stays the same.

1. Fill in the form per the table above and click **Install**. CasaOS
   creates and starts the container.
2. Verify: the app's tile shows on your CasaOS dashboard, and its **Open**
   button leads to the dashboard — you should see the status card showing
   Online, uptime, latency, and guild count.
3. Register slash commands once `CLIENT_ID`/`GUILD_ID` are set (one-time):
   open the app's console/exec feature from CasaOS's app management view
   (current CasaOS versions expose a per-app "Console"/terminal action) and
   run:
   ```bash
   node bot/src/deploy-commands.js
   ```
   If your CasaOS version doesn't expose a per-app console, use its
   system-wide **Terminal** app or SSH instead:
   `docker exec rem1706bot node bot/src/deploy-commands.js`.
   You should see `[deploy-commands] registering 6 command(s)...` followed
   by `[deploy-commands] done`.
4. **Updating**: when a new image lands on `ghcr.io/rem1706/rem1706bot:latest`
   (after every push to `main`), use CasaOS's per-app **Update** action if
   it detects a newer image; otherwise remove and reinstall.
5. **Removing**: uninstall from the app's management menu in CasaOS.

> The field values above are verified against a real CasaOS "Install a
> customized app" screen. What's *not* verified end-to-end in this
> environment: actually clicking Install and confirming the container
> comes up healthy (no CasaOS deployment available here to do that against
> — and the repo/image are still private right now regardless, so this
> path won't even get that far until that changes). If something doesn't
> match what you see, fall back to Method B, which **is** verified working
> end-to-end.

### Method B — manual `docker login` + `docker compose` (fallback: keep repo/image private, or Method A doesn't work)

A shell-based path that works regardless of repo/image visibility.
Prerequisites: a shell on the host running CasaOS (SSH, or CasaOS's
built-in **Terminal** app), and `docker compose version` confirmed present
(CasaOS bundles Compose v2 — don't fall back to the legacy standalone
`docker-compose` binary; this file targets v2 syntax). Pick a directory for
the deployment, e.g. `~/apps/rem1706bot`, and `mkdir -p ~/apps/rem1706bot
&& cd ~/apps/rem1706bot` — the steps below assume you're there.

#### Step 1 — registry auth (one-time, only needed if the image is private)

```bash
docker login ghcr.io -u <your-github-username>
```

Password: a GitHub Personal Access Token (classic) with the
`read:packages` scope — not your GitHub password. Create one at GitHub →
Settings → Developer settings → Personal access tokens → Tokens (classic)
→ Generate new token → check `read:packages` → Generate; copy it
immediately (GitHub only shows it once) and paste it as the password.

This logs in as whatever user you're running the shell as. That's fine for
this method (plain `docker compose` runs as that user too) — it's only
Method A that would additionally need `sudo docker login ghcr.io`, because
CasaOS's own backend service runs as root and doesn't see a non-root
login; Method B doesn't need that.

#### Step 2 — get `docker-compose.yml` onto the host

```bash
scp docker-compose.yml <user>@<host>:~/apps/rem1706bot/
```

or clone the whole repo into that directory instead (`git clone
<repo-url> .`) if you'd rather track changes with `git pull` later —
requires an SSH key or PAT with `repo` scope for a private repo.

#### Step 3 — configure environment

Edit `docker-compose.yml` directly — env vars are inlined in it, there's no
separate `.env` to copy:

```bash
nano docker-compose.yml   # or vim/vi
```

At minimum set `DISCORD_TOKEN` under `environment:`. Set `CLIENT_ID` and
`GUILD_ID` too now if you're about to run Step 5 (or add them later and
re-run `docker compose up -d` to pick them up). Leave the port mapping at
its default (`4321`) unless something else on the host already uses that
port — if you change it, update both the `ports:` entry and
`x-casaos.port_map` together.

#### Step 4 — pull and start

```bash
docker compose pull && docker compose up -d
```

`docker compose pull` is the step that needs Step 1's registry auth — if it
fails with a 401/403, re-check `docker login ghcr.io`.

#### Step 5 — register slash commands (one-time)

With `CLIENT_ID` and `GUILD_ID` filled in (from Step 3):

```bash
docker exec rem1706bot node bot/src/deploy-commands.js
```

You should see `[deploy-commands] registering 6 command(s)...` followed by
`[deploy-commands] done`. Re-run this any time you add or change a slash
command in `bot/src/commands/` and rebuild/redeploy the image — it isn't run
automatically on every boot.

#### Step 6 — verify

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

Finally, open `http://<host>:4321` in a browser on the same network — you
should see the status card showing Online, uptime, latency, and guild
count.

#### Step 7 — updating

Whenever a new image is pushed to `ghcr.io/rem1706/rem1706bot:latest` (i.e.
after every push to `main`):

```bash
cd ~/apps/rem1706bot
git pull   # only if you cloned the repo here instead of just copying the compose file
docker compose pull && docker compose up -d
```

`docker compose up -d` only recreates the container if the pulled image
actually changed, so this is safe to run repeatedly.

### Troubleshooting (both methods)

- **Method A: pull fails / app won't install**: almost certainly the
  repo/image aren't actually public yet, or the icon URL 404s because the
  repo is private — see the "only works if public" note above. Use Method
  B instead if you want to stay private.
- **Method B: pull fails / 401/403 unauthorized**: the registry-auth step
  wasn't done (or the PAT lacks `read:packages`, or it expired). Re-run
  `docker login ghcr.io` with a fresh PAT.
- **Dashboard unreachable at `http://<host>:4321`**: check `docker compose
  ps` / CasaOS's app view shows the container running (not
  restarting/exited); check its logs for a crash; confirm no other service
  on the host (including CasaOS itself) already binds that port — change
  the port mapping (Method A step 3 / Method B step 3) if so. `curl
  http://localhost:4321/api/status` directly on the host first, to rule out
  a network/firewall issue between your browser and the host.
- **Bot shows offline in Discord / logs show `TokenInvalid`**:
  `DISCORD_TOKEN` is wrong or was reset in the Developer Portal since — get
  a fresh token, set it (via CasaOS's app settings for Method A, or by
  editing `docker-compose.yml` for Method B), and restart/redeploy.
- **`docker exec rem1706bot ...` says "No such container"**: the container
  name comes from `container_name: rem1706bot` in `docker-compose.yml` —
  confirm it wasn't changed, and that the container actually started
  successfully.
- **Wrong architecture / "exec format error"**: shouldn't happen — the CI
  workflow publishes a multi-arch (amd64+arm64) manifest and Docker will
  pull the matching variant (amd64 or arm64) automatically — but if it
  does, confirm `docker version` reports the expected architecture under
  `Server → Arch`.

### Removing it

Method A: uninstall from the app's management menu in CasaOS.

Method B:
```bash
docker compose down       # stops and removes the container
docker rmi ghcr.io/rem1706/rem1706bot:latest   # optional: also remove the image
```

## Self-update (dashboard)

The dashboard has an **Update** card that can check for and apply new
images without SSH — but it's opt-in and off by default, because of what it
actually requires.

### How it works

`bot/src/update.js` shells out to `docker compose pull` / `docker compose
up -d` against the deployment's own `docker-compose.yml`, running as a
subprocess inside the bot's own container. For that to be possible, the
container needs:

- the host's Docker socket mounted in (`/var/run/docker.sock`) — this is
  **root-equivalent access to the whole host**, not a narrow permission;
  anything that can reach the socket can start/stop/inspect any container,
  read any other container's environment variables (secrets included), and
  more.
- `docker-cli` + the compose plugin installed in the image (they are, in
  the runtime stage, only for this).
- the compose file's own directory mounted read-only (`/deploy`), so the
  `docker compose` CLI inside the container can read the same file that
  describes it.
- if the image is private, the registry credentials it needs, mounted
  read-only from the host's own `~/.docker/config.json`.

All of that is real privilege escalation, on a dashboard that otherwise has
**no authentication at all** (see the Known limitation below). That
combination is why the two endpoints this powers (`/api/update/check`,
`/api/update/apply`) are gated behind HTTP Basic Auth via `ADMIN_PASSWORD`,
and **fail closed**: if `ADMIN_PASSWORD` is unset, they return `503`
unconditionally rather than falling back to open access, and the
dashboard's Update card doesn't render at all (it checks the unauthenticated
`/api/update/enabled` first and hides itself if the feature isn't
configured).

### Enabling it

In `docker-compose.yml`, set a real `ADMIN_PASSWORD` (Method B: edit the
file directly; Method A: fill it in as a form field — see the field table
above). The three extra volume mounts (`docker.sock`, `.:/deploy:ro`,
`${HOME}/.docker/config.json:...:ro`) are already in the shipped compose
file; `${HOME}` only resolves correctly when running via `docker compose`
itself (Method B) — if you're filling in CasaOS's manual form (Method A),
you'll need to type the actual resolved host path (e.g.
`/home/youruser/.docker/config.json`) instead of the literal `${HOME}`
text, since CasaOS's form doesn't do shell-style variable interpolation.

Once set, the dashboard's Update card appears: enter the admin password,
**Check for updates** (this actually runs `docker compose pull` and diffs
the image digest before/after — cheap when nothing changed, since Docker
only exchanges manifests, not layer data, for an unchanged image), then
**Apply update** if one's available. Applying fires the update detached
(so it survives this container being replaced mid-update) and responds
immediately; the bot restarts within a few seconds.

### If you'd rather not

This is entirely optional. Leaving `ADMIN_PASSWORD` unset keeps the feature
fully disabled (the volume mounts stay harmless/unused) and the documented
`docker compose pull && docker compose up -d` over SSH (Method B, Step 4)
remains the way to update — no socket access, no added attack surface.

## Known limitation / TODO

The dashboard page has **no authentication**. This is acceptable for a
private home-network deployment where the port isn't exposed to the
internet, but it must not be exposed publicly as-is. Add auth (even
something simple like HTTP basic auth in front of it) before doing so.
