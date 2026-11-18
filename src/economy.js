const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

// Balances are per server: the same user has a separate wallet in every
// guild. Stored in data/economy.db next to package.json (gitignored), which
// Pelican keeps across restarts, updates and reinstalls.
const DB_FILE = process.env.ECONOMY_DB || path.join(__dirname, '..', 'data', 'economy.db');

const STARTING_BALANCE = 1000;
const DAILY_AMOUNT = 500;
const DAILY_COOLDOWN_MS = 24 * 60 * 60 * 1000;
const MIN_BET = 10;

fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
const db = new DatabaseSync(DB_FILE);
db.exec(`
  CREATE TABLE IF NOT EXISTS wallets (
    guild_id   TEXT    NOT NULL,
    user_id    TEXT    NOT NULL,
    balance    INTEGER NOT NULL,
    last_daily INTEGER,
    PRIMARY KEY (guild_id, user_id)
  )
`);

const stmts = {
  ensure: db.prepare('INSERT OR IGNORE INTO wallets (guild_id, user_id, balance) VALUES (?, ?, ?)'),
  get: db.prepare('SELECT balance, last_daily FROM wallets WHERE guild_id = ? AND user_id = ?'),
  add: db.prepare('UPDATE wallets SET balance = balance + ? WHERE guild_id = ? AND user_id = ?'),
  // Only succeeds if the wallet can cover it, so a balance can never go negative.
  take: db.prepare('UPDATE wallets SET balance = balance - ? WHERE guild_id = ? AND user_id = ? AND balance >= ?'),
  setDaily: db.prepare('UPDATE wallets SET last_daily = ? WHERE guild_id = ? AND user_id = ?'),
  top: db.prepare('SELECT user_id, balance FROM wallets WHERE guild_id = ? ORDER BY balance DESC LIMIT ?'),
  bottom: db.prepare('SELECT user_id, balance FROM wallets WHERE guild_id = ? ORDER BY balance ASC LIMIT 1'),
};

function ensure(guildId, userId) {
  stmts.ensure.run(guildId, userId, STARTING_BALANCE);
}

function getBalance(guildId, userId) {
  ensure(guildId, userId);
  return stmts.get.get(guildId, userId).balance;
}

function add(guildId, userId, amount) {
  ensure(guildId, userId);
  stmts.add.run(amount, guildId, userId);
  return getBalance(guildId, userId);
}

// Returns true if the amount was taken, false if the balance was too low.
function take(guildId, userId, amount) {
  ensure(guildId, userId);
  return stmts.take.run(amount, guildId, userId, amount).changes === 1;
}

function transfer(guildId, fromId, toId, amount) {
  ensure(guildId, toId);
  db.exec('BEGIN');
  try {
    if (!take(guildId, fromId, amount)) {
      db.exec('ROLLBACK');
      return false;
    }
    stmts.add.run(amount, guildId, toId);
    db.exec('COMMIT');
    return true;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

// Returns { ok: true, balance } or { ok: false, retryAt } (ms timestamp).
function claimDaily(guildId, userId, now = Date.now()) {
  ensure(guildId, userId);
  const { last_daily: last } = stmts.get.get(guildId, userId);
  if (last != null && now - last < DAILY_COOLDOWN_MS) {
    return { ok: false, retryAt: last + DAILY_COOLDOWN_MS };
  }
  stmts.setDaily.run(now, guildId, userId);
  return { ok: true, balance: add(guildId, userId, DAILY_AMOUNT) };
}

function top(guildId, limit = 10) {
  return stmts.top.all(guildId, limit);
}

// The poorest wallet in the server, or undefined if nobody has one yet.
function bottom(guildId) {
  return stmts.bottom.get(guildId);
}

function formatCoins(n) {
  return `${n.toLocaleString('en-US')} 🪙`;
}

// Shared by every game: checks the server context and takes the bet up
// front. Replies with the reason and returns false if the bet can't be
// placed, so the caller just returns.
async function placeBet(interaction, amount) {
  if (!interaction.guildId) {
    await interaction.reply({ content: 'Gambling only works in a server.', ephemeral: true });
    return false;
  }
  if (!take(interaction.guildId, interaction.user.id, amount)) {
    const balance = getBalance(interaction.guildId, interaction.user.id);
    await interaction.reply({
      content: `You can't bet ${formatCoins(amount)}, you only have ${formatCoins(balance)}.`,
      ephemeral: true,
    });
    return false;
  }
  return true;
}

module.exports = {
  STARTING_BALANCE,
  DAILY_AMOUNT,
  MIN_BET,
  getBalance,
  add,
  take,
  transfer,
  claimDaily,
  top,
  bottom,
  formatCoins,
  placeBet,
};
