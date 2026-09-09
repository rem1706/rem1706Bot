# rem1706Bot

A private Discord bot (discord.js v14) with a small companion status dashboard
(Astro + a React island), packaged as a single Docker image and deployed to a
self-hosted CasaOS instance on a Raspberry Pi 4B. Both the GitHub repo and
the built image are private.

Slash commands, grouped by kind:

- **Utility**: `/status`, `/ping`, `/uptime`, `/help`, `/avatar`, `/roll`
- **Fun**: `/coinflip`, `/8ball`, `/choose`, `/remindme`
- **Info**: `/userinfo`, `/serverinfo`
- **Moderation** (each gated behind the matching Discord permission — see
  [Invite URL](#invite-url)): `/kick`, `/ban`, `/timeout`, `/purge`

Individual commands can be disabled per-server at runtime from the
dashboard's Commands widget without a redeploy (see below) — useful if a
moderation command needs to be turned off quickly in one server without
affecting the others.

The dashboard shows live status, recent command activity (filterable by
server), the guilds the bot is in, and per-command enable/disable toggles,
gated behind a single admin login set up on first boot (see
[Authentication](#authentication)).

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
    commandConfig.js   persisted per-command enable/disable state (see Command toggles)
    duration.js    shared "10m"/"2h"/"1d" parser (used by /remindme, /timeout)
    api.js         API routes, auth gating, serves the dashboard's static build in prod
    auth.js        persisted admin-password setup/verify (see Authentication)
    update.js      self-update feature (see Self-update)
    config.js
    index.js       entry point -- also registers slash commands globally on login
    deploy-commands.js   manual/CI override for the same global command sync
data/              gitignored -- admin-credentials.json, command-config.json, and the
                   update-watcher's trigger file persist here (docker-compose.yml's
                   `data` volume)
dashboard/         Astro + React, styled with Tailwind + Base UI
  src/
    components/App.tsx          root: AuthGate + navbar + the widget grid
    components/AuthGate.tsx     setup/login flow, wraps everything else
    components/SetupForm.tsx, LoginForm.tsx
    components/ServerSelector.tsx   navbar server picker (Base UI Select)
    components/widgets/         StatusWidget, LatencyWidget, ActivityWidget,
                                 ServersWidget, CommandsWidget, UpdateCard -- one file each
    lib/auth.tsx        auth context (authFetch, credentials)
    lib/useBotStatus.ts  shared polling hook for /api/status
    lib/format.ts, lib/widgetStyles.ts
    pages/index.astro
scripts/update-watcher.sh   host-side cron script for the Update card's Apply
                             step (see Self-update) -- never runs in a container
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
   sure **Public Bot** is turned **OFF** (this bot is private — only the
   application owner can invite it, but the owner can still add it to as
   many servers as they like).

That's it — no Client ID or Guild ID to copy anywhere. The bot derives its
own application ID from the token at startup, and slash commands are
registered **globally** (every server it's invited to, plus DMs) rather
than to one hardcoded guild, so the same setup works whether the bot is in
one server or fifty.

### Invite URL

Under **OAuth2 → URL Generator**, select scopes `bot` and
`applications.commands`. Under **Bot Permissions**, also select:

- **Kick Members** — for `/kick`
- **Ban Members** — for `/ban`
- **Timeout Members** — for `/timeout`
- **Manage Messages** — for `/purge`

None of the other commands need any special permission beyond sending
messages/replying to interactions. If you skip these, everything else
still works — the moderation commands just reply with "I don't have
permission to..." instead of a raw Discord API error when used. Open the
generated URL and invite the bot to as many of your own servers as you
like — the same commands work in all of them with no extra setup.

Each moderation command is also restricted on the Discord side to members
who already have the matching permission in that server (e.g. only
someone with Kick Members can even see/use `/kick`) — inviting the bot
with these permissions doesn't hand moderation powers to everyone, only
to people who already had them.

> Global command registration can take up to an hour to propagate to a
> newly-added server the first time; subsequent restarts/updates re-sync
> instantly for servers the bot was already in.

## Environment variables

### `bot/.env` (local dev — copy from `bot/.env.example`)

| Variable        | Required | Default     | Notes                                |
|------------------|:--------:|-------------|---------------------------------------|
| `DISCORD_TOKEN`  | yes      | —           | bot token — the only thing required to boot |
| `API_PORT`       | no       | `3001`      | internal Express API port              |
| `API_HOST`       | no       | `127.0.0.1` | bind address (localhost by default)    |
| `ADMIN_USER`     | no       | `admin`     | Basic Auth username for the whole dashboard — see [Authentication](#authentication) |
| `ADMIN_CREDENTIALS_FILE` | no | `/data/admin-credentials.json` | Where the hashed admin password is persisted. Change only for local dev — the deployed container always uses `/data` (matching `docker-compose.yml`'s volume) |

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
pnpm dev                # runs the bot and the Astro dev server together
```

Slash commands register themselves globally the moment the bot logs in
(see `bot/src/index.js`) — no separate deploy step needed. If you want to
force a re-sync without restarting the bot (e.g. right after editing a
command), run `pnpm --filter rem1706Bot-bot deploy-commands`.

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
  -v "$(pwd)/data:/data" \
  rem1706bot:local
curl http://localhost:4321/api/auth/status   # {"configured":false,...} until you complete setup in the browser
curl http://localhost:4321/api/status        # 428 until then -- see Authentication
```

`/api/status` (and everything else with real data) requires completing the
dashboard's first-boot setup first — see [Authentication](#authentication).
The `-v .../data:/data` mount is what makes that persist across
`docker restart`/recreation; without it every restart resets to first-boot.

This was built and run locally during development (`docker build` then
`docker run`, with the auth flow, `/api/status` route, and the dashboard's
static HTML all verified over the published port, and
`bot/src/deploy-commands.js` confirmed reachable/loadable inside the built
image). If you're picking this repo up in an environment with no Docker
daemon available, that verification can't be repeated there — check
`docker version` first.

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
| Volumes (+ Add) | container `/data` → a host path of your choice (**required** — see [Authentication](#authentication), this is where the admin password persists). Add the three extra mounts from [Self-update](#self-update-dashboard) too if you want that optional feature |
| Environment Variables (+ Add) | `DISCORD_TOKEN` = your bot token (**required** — nothing else needed) |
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
2. Open the dashboard via CasaOS's **Open** button (or `http://<host>:4321`
   directly) — you'll land on a first-boot setup screen, not the status
   page yet. Choose an admin password there (see
   [Authentication](#authentication)) before continuing.
3. Verify: after setup/login, you should see the status card showing
   Online, uptime, latency, and guild count. Slash commands register
   themselves globally the moment the bot logs in — nothing else to do
   (they can take up to an hour to show up the first time in a
   newly-invited server).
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

At minimum set `DISCORD_TOKEN` under `environment:` — that's the only
variable required. Leave the port mapping at its default (`4321`) unless
something else on the host already uses that port — if you change it,
update both the `ports:` entry and `x-casaos.port_map` together.

#### Step 4 — pull and start

```bash
docker compose pull && docker compose up -d
```

`docker compose pull` is the step that needs Step 1's registry auth — if it
fails with a 401/403, re-check `docker login ghcr.io`.

Slash commands register themselves globally the moment the bot logs in —
no separate registration step. If you want to force a re-sync without
restarting the container (e.g. right after you've pushed a new image with
an added/changed command), you can still run:

```bash
docker exec rem1706bot node bot/src/deploy-commands.js
```

#### Step 5 — verify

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

Finally, open `http://<host>:4321` in a browser on the same network — the
first visit lands on a setup screen, not the status page (see
[Authentication](#authentication)); choose an admin password there, then
you should see the status card showing Online, uptime, latency, and guild
count.

#### Step 6 — updating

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

## Authentication

The whole dashboard requires login — there's a single admin account, set up
on first boot rather than pre-configured.

**How it works**: `bot/src/auth.js` persists a salted-hash of the admin
password to `/data/admin-credentials.json` (the `data` volume in
`docker-compose.yml` — **required**, not optional, since without it the
password resets on every container recreation). `bot/src/api.js` gates
every data/action route (`/api/status`, `/api/update/*`) behind HTTP Basic
Auth checked against that hash, and fails closed: before the password is
set, those routes return `428` rather than allowing access. Only the static
app shell (the HTML/JS/CSS bundle itself, not any bot data) is served
without auth — it has to be, so the browser can load the login/setup form
in the first place. No data or action is reachable without logging in.

**First boot**: open the dashboard and you'll see a setup screen instead of
a login — choose a password there (minimum 8 characters). It can't be
changed later through the UI; to reset it, stop the container and delete
`admin-credentials.json` from the `data` volume, which puts it back into
first-boot state.

**Username**: set via `ADMIN_USER` (default `admin`) — it's a label, not a
secret, and isn't itself part of what's persisted.

**Session behavior**: the browser stores the entered credentials in
`sessionStorage` (cleared when the tab closes) and attaches them as a Basic
Auth header on every API request — not a real server-side session, just
enough to avoid re-prompting on every poll.

## Command toggles (dashboard)

Toggles are **per server** — pick a server with the navbar's server
selector first; the Commands widget prompts for one if none is selected.
Flipping a switch calls `POST /api/commands/:name/toggle` with the
selected `guildId` (gated behind login like everything else), which
persists the disabled/enabled set to `/data/command-config.json`
(`bot/src/commandConfig.js` — same `/data` volume as the admin password,
so it survives container recreation) and takes effect immediately, only
in that server. Commands run in a DM aren't affected by any server's
toggle state (moderation commands are unusable in DMs anyway).

Disabling a command does **not** unregister it from Discord — it stays
visible in the `/` picker, but running it replies "This command is
currently disabled by an admin." instead of executing (checked in
`bot/src/index.js`'s interaction handler, before the command's own code
ever runs). This is deliberate: actually removing/re-adding a command from
Discord's global command list can take up to an hour to propagate, which
would make the toggle useless for something like quickly turning off
`/purge` mid-incident.

## Self-update (dashboard)

The dashboard has an **Update** card that can check for and apply new
images without SSH — but it's opt-in, because of what it actually requires
on top of the login above.

### How it works

`bot/src/update.js` shells out to `docker` (via the mounted socket) for two
different things, and they aren't equally safe to run from inside the
container:

- **Check**: runs `docker compose pull` and diffs the local image digest
  before/after — cheap when nothing changed (Docker only exchanges
  manifests, not layer data). This just downloads image layers; it never
  touches the running container, so it's safe to run as a subprocess
  inside the bot's own container.
- **Apply**: does **not** run `docker compose up -d` from inside the
  container. An earlier version did, and it reliably corrupted the
  deployment: `up -d` replaces the running container by creating a new
  one, starting it, then killing the old one — but the process issuing
  that command was itself a process *inside* the container being killed,
  so it routinely got cut off mid-replace, leaving a half-created new
  container and a force-killed original (exactly the "stuck restarting /
  duplicate container" state — if you've hit that, this is why). Instead,
  clicking **Apply update** just writes a small trigger file to `/data`;
  a separate script running directly on the **host** (`scripts/update-watcher.sh`,
  via cron — see [Enabling it](#enabling-it) below) notices the trigger and
  performs the actual `docker compose pull && docker compose up -d` itself,
  outside any container. Because the process doing the replacing isn't the
  thing being replaced, there's no race to lose.

For either half to work, the container needs:

- the host's Docker socket mounted in (`/var/run/docker.sock`) — this is
  **root-equivalent access to the whole host**, not a narrow permission;
  anything that can reach the socket can start/stop/inspect any container,
  read any other container's environment variables (secrets included), and
  more.
- `docker-cli` + the compose plugin installed in the image (they are, in
  the runtime stage, only for this).
- the compose file's own directory mounted read-only (`/deploy`), so the
  `docker compose` CLI inside the container can read the same file that
  describes it (used by the check step).
- if the image is private, the registry credentials it needs, mounted
  read-only from the host's own `~/.docker/config.json`.

All of that is real privilege escalation. The mitigation is the login above
(these endpoints are gated the same as everything else) plus the fact that
the feature only activates if those specific mounts are actually present:
`/api/update/enabled` checks for the socket and the mounted compose file at
runtime (`bot/src/update.js`'s `isAvailable()`), and the Update card doesn't
render at all if either is missing — so removing the mounts (see "If you'd
rather not" below) fully disables it, no env var needed.

### Enabling it

The three extra volume mounts (`docker.sock`, `.:/deploy:ro`,
`${HOME}/.docker/config.json:...:ro`) are already in the shipped compose
file — nothing to configure beyond having completed the Authentication
setup above. `${HOME}` only resolves correctly when running via `docker
compose` itself (Method B) — if you're filling in CasaOS's manual form
(Method A), you'll need to type the actual resolved host path (e.g.
`/home/youruser/.docker/config.json`) instead of the literal `${HOME}`
text, since CasaOS's form doesn't do shell-style variable interpolation.

**One more one-time step, required for the Apply half specifically**:
copy `scripts/update-watcher.sh` onto the host, next to `docker-compose.yml`
(the same directory `docker compose` is run from), make it executable, and
add a cron entry:

```bash
scp scripts/update-watcher.sh <user>@<host>:~/apps/rem1706bot/
ssh <user>@<host>
chmod +x ~/apps/rem1706bot/update-watcher.sh
crontab -e
# add this line -- runs every minute, but it's a no-op unless an update
# was actually requested, so this is cheap:
* * * * * /home/youruser/apps/rem1706bot/update-watcher.sh
```

(If you cloned the whole repo onto the host instead of just copying
`docker-compose.yml`, the script is already there at `scripts/update-watcher.sh`
— just symlink or copy it next to `docker-compose.yml` and skip the `scp`.)

**Also fix `data/`'s ownership, once**: the bot container runs as root, so
if `data/` didn't already exist on the host before the container's first
boot, Docker auto-created it as `root:root` when the bind mount was set
up — which means your own user (running the cron job above) can't delete
the trigger file the container writes there, even though it can create
new files fine. Check and fix if needed:

```bash
ls -ld ~/apps/rem1706bot/data   # root root means you need the chown below
sudo chown "$(whoami)" ~/apps/rem1706bot/data
```

This only changes who owns the `data/` *directory* (i.e. who can
create/delete files in it) — the container still runs as root and can
write to it regardless, and `admin-credentials.json` inside it is
unaffected. Without this, `update-watcher.sh` still applies the update
correctly (it runs the pull+recreate before trying to clean up the
trigger file), it'll just log a harmless "could not remove trigger file"
warning and re-run the same update on the next cron tick.

Without this cron job, clicking **Apply update** in the dashboard will
write the trigger file but nothing will ever pick it up — the Check button
still works either way, since it doesn't need the watcher.

Once logged in, the dashboard's Update card appears (if the mounts are
present): **Check for updates**, then **Apply update** if one's available.
Applying responds immediately with a note that the host-side watcher picks
it up within a minute — the bot actually restarts once that cron tick runs
and the watcher's `docker compose pull && up -d` completes, not
instantly. `scripts/update-watcher.sh` logs each run (with a lock file to
avoid overlapping runs) to `update-watcher.log` next to `docker-compose.yml`
on the host — check there if an apply doesn't seem to have taken effect.

### If you'd rather not

This is entirely optional. Remove the three self-update-specific mounts
(`docker.sock`, `.:/deploy:ro`, the registry-config mount — keep the `data`
volume, that one's for login, not this) from `docker-compose.yml` and skip
the cron setup above to disable the feature entirely — the Update card
won't render, and the documented `docker compose pull && docker compose up
-d` over SSH (Method B, Step 4) remains the way to update — no socket
access, no added attack surface.

## Known limitation / TODO

All dashboard data/actions require login (see [Authentication](#authentication)),
but the static app shell (HTML/JS/CSS) itself is still served without auth —
unavoidable, since the browser needs it to render the login form at all. No
bot data or state-changing action is exposed by that, but don't treat "the
page loads" as "you're authenticated". If this is ever exposed beyond a
private home network, that's still one more reason (on top of the usual
ones) to put a real reverse proxy / VPN in front of it rather than the
published port directly.
