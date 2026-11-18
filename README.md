# rem1706Bot

A private Discord bot (discord.js v14).

Slash commands, grouped by kind:

- **Utility**: `/status`, `/ping`, `/uptime`, `/help`, `/avatar`, `/roll`
- **Fun**: `/coinflip`, `/8ball`, `/choose`, `/remindme`
- **Info**: `/userinfo`, `/serverinfo`
- **Moderation** (each gated behind the matching Discord permission — see
  [Invite URL](#invite-url)): `/kick`, `/ban`, `/timeout`, `/purge`

## Repo layout

```
src/
  commands/          one file per slash command ({ data, execute } exports)
  commandHandler.js  auto-loads everything in commands/
  duration.js        shared "10m"/"2h"/"1d" parser (used by /remindme, /timeout)
  config.js          loads .env
  index.js           entry point -- also registers slash commands globally on login
  deploy-commands.js manual override for the same global command sync
```

Adding a new slash command only requires adding one file to
`src/commands/` that exports `{ data, execute }`.

## Discord Developer Portal setup

1. Go to https://discord.com/developers/applications and create a new
   application.
2. Under **Bot**: click "Reset Token" to get your `DISCORD_TOKEN`, and make
   sure **Public Bot** is turned **OFF** (only the application owner can
   invite it, to as many servers as they like).

No Client ID or Guild ID needed. The bot derives its application ID from the
token, and slash commands are registered **globally** on login.

### Invite URL

Under **OAuth2 → URL Generator**, select scopes `bot` and
`applications.commands`. Under **Bot Permissions**, also select:

- **Kick Members** — for `/kick`
- **Ban Members** — for `/ban`
- **Timeout Members** — for `/timeout`
- **Manage Messages** — for `/purge`

Without these, everything else still works; the moderation commands just
reply with "I don't have permission to...". Each moderation command is also
restricted on the Discord side to members who already have the matching
permission in that server.

> Global command registration can take up to an hour to propagate to a
> newly-added server the first time.

## Configuration

Copy `.env.example` to `.env` next to `package.json`:

| Variable        | Required | Notes                 |
|-----------------|:--------:|-----------------------|
| `DISCORD_TOKEN` | yes      | bot token             |

## Running

Requires Node 22+.

```bash
npm install
npm start          # or: npm run dev (restarts on file changes)
```

To force a command re-sync without restarting: `npm run deploy-commands`.

### Pelican Panel (Node.js generic egg)

- Git Repo Address: this repo (private, so set Git Username + a read-only access token)
- Main file: `src/index.js`
- Create `.env` with `DISCORD_TOKEN=...` in `/home/container` via the File Manager
- No port/allocation needed
