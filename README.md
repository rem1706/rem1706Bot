# rem1706Bot

A private Discord bot (discord.js v14).

Slash commands, grouped by kind:

- **Utility**: `/status`, `/ping`, `/uptime`, `/help`, `/avatar`, `/roll`
- **Fun**: `/coinflip`, `/8ball`, `/choose`, `/remindme`
- **Info**: `/userinfo`, `/serverinfo`
- **Economy**: `/balance`, `/daily`, `/leaderboard`, `/give`, `/job`, `/shame`
- **Gambling**: `/slots`, `/betflip`, `/roulette`, `/blackjack`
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

## Economy & gambling

Coins are fake, in-bot only. Balances are **per server** (each server has its own
economy and leaderboard) and stored in SQLite at `data/economy.db` via Node's
built-in `node:sqlite` (no extra dependency). Override the path with `ECONOMY_DB`.

- New members start with 1,000 coins, `/daily` gives 500 every 24h, minimum bet is 10.
- `/balance` also shows your job level and gambling/accident stats. `/shame` calls out whoever has the highest net loss (gambling losses - wins + job accidents), without pinging them.
- `/job`: every 30 minutes, max 10 per day (resets at midnight Swiss time), 85% chance to earn 50-250, 15% chance of an accident costing 25-100 (never below 0). Each shift gives 1 XP; every 10 XP is a job level (max 10, Intern to CEO) with +10% pay per level and 1% fewer accidents.
- `/slots`: three of a kind pays 3x (🍒) up to 200x (💎), any pair returns the bet. ~95% return.
- `/betflip`: 50/50, pays 2x.
- `/roulette`: European wheel (0-36). Colors, odd/even, 1-18/19-36 pay 2x, a single number pays 36x.
- `/blackjack`: Hit/Stand buttons, dealer stands on 17, blackjack pays 3:2. No click for 60s = automatic stand.

Bets are taken before the game starts, so an in-progress blackjack hand is lost if the bot restarts.

## Console commands

Type these into the Pelican console (they go to the bot's stdin). Get IDs by enabling Developer Mode in Discord, then right-click a server or user → Copy ID.

```
help                          list commands
reset all                     wipe every wallet in every server (asks to confirm)
reset server <guildId>        wipe one server's economy
reset user <guildId> <userId> reset one person to the starting balance
give <guildId> <userId> <amt> add coins (negative amount takes, never below 0)
stats <guildId>               top 5 + biggest loser for a server
```

## Running

Requires Node 22.13+.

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
