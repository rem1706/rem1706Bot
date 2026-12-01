# rem1706Bot

A Discord bot (discord.js v14).

Slash commands, grouped by kind:

- **Utility**: `/status`, `/ping`, `/uptime`, `/help`, `/avatar`, `/roll`
- **Fun**: `/coinflip`, `/8ball`, `/choose`, `/remindme`
- **Info**: `/userinfo`, `/serverinfo`
- **Economy**: `/balance`, `/daily`, `/leaderboard`, `/give`, `/job`, `/shame`
- **Shop**: `/shop`, `/inventory`, `/use`
- **Gambling**: `/slots`, `/betflip`, `/roulette`, `/blackjack`
- **Moderation** (each gated behind the matching Discord permission — see
  [Invite it](#2-invite-it-to-your-server)): `/kick`, `/ban`, `/timeout`, `/purge`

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

## Setup

You need [Node.js](https://nodejs.org) 22.13 or newer and a Discord account.

### 1. Create the bot

1. Go to https://discord.com/developers/applications and create a new
   application.
2. Under **General Information**, copy the **Application ID** (used in step 2).
3. Under **Bot**, click **Reset Token** and copy the token. Keep it secret.
4. To be the only one who can invite the bot, turn **Public Bot** off. If
   Discord refuses to save that, first set the install link under
   **Installation** to **None**.

No privileged gateway intents are needed.

### 2. Invite it to your server

Replace `YOUR_APPLICATION_ID` and open the link:

```
https://discord.com/oauth2/authorize?client_id=YOUR_APPLICATION_ID&scope=bot+applications.commands&permissions=1099511635974
```

It asks for these permissions, used only by the moderation commands:

- **Kick Members** for `/kick`
- **Ban Members** for `/ban`
- **Timeout Members** for `/timeout`
- **Manage Messages** for `/purge`

Without them everything else still works. Each moderation command is limited to
members who have the matching permission, and only works on members ranked below
them. For the bot to act on someone, its own role must be above theirs.

### 3. Run it

```bash
git clone https://github.com/rem1706/rem1706Bot.git
cd rem1706Bot
npm install
cp .env.example .env   # then put your token after DISCORD_TOKEN=
npm start
```

When the log shows `[bot] logged in as ...` and `synced ... global command(s)`,
type `/ping` in your server.

Use `npm run dev` to restart on file changes, and `npm run deploy-commands` to
force a command sync without restarting.

### Hosting on Pelican Panel (Node.js generic egg)

- Git Repo Address: `https://github.com/rem1706/rem1706Bot`
- Main file: `src/index.js`
- Create `.env` with `DISCORD_TOKEN=...` in `/home/container` via the File Manager
- No port/allocation needed

### Updating

```bash
git pull
npm install
npm start
```

### Backups

All coins and stats are in `data/economy.db`. Stop the bot and copy that file.

If `data/bot.db` from an older version exists, its balances, daily cooldowns and gambling totals are imported once on startup, and coins in open bets are refunded.

### Troubleshooting

| Problem | Fix |
|---------|-----|
| `DISCORD_TOKEN is required` | `.env` is missing next to `package.json`, or the token line is empty. |
| `login failed` with `TokenInvalid` | Reset the token in the Developer Portal and update `.env`. |
| Slash commands don't show up | Global commands can take up to an hour the first time. Restart the Discord app, and check the bot was invited with `applications.commands`. |
| "I don't have permission to..." | Give the bot's role that permission. |
| "I can't ... that member" | Move the bot's role above theirs. The server owner can't be moderated. |
| `node:sqlite` error on start | Update Node.js to 22.13 or newer. |

## Configuration

Settings are read from `.env` next to `package.json`, or from the environment:

| Variable        | Required | Notes                                          |
|-----------------|:--------:|------------------------------------------------|
| `DISCORD_TOKEN` | yes      | bot token                                      |
| `ECONOMY_DB`    | no       | database path, default `data/economy.db`       |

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

Bets are taken before the game starts, so an in-progress blackjack hand is lost if the bot restarts. Pending `/remindme` reminders are lost on restart too.

### Shop

`/shop view` shows 6 random items per server, changing at midnight Swiss time. `/shop buy` puts an item in your inventory (daily limits apply), and `/use` activates it or pranks a member (max 3 pranks per target per day). Luck Level is permanent (max 5) and applies on purchase. Luck and items never affect gambling.

## Console commands

Type these into the terminal running the bot, or the Pelican console (they go to the bot's stdin). Get IDs by enabling Developer Mode in Discord, then right-click a server or user → Copy ID.

```
help                          list commands
reset all                     wipe every wallet in every server (asks to confirm)
reset server <guildId>        wipe one server's economy
reset user <guildId> <userId> reset one person to the starting balance
give <guildId> <userId> <amt> add coins (negative amount takes, never below 0)
stats <guildId>               top 5 + biggest loser for a server
```
