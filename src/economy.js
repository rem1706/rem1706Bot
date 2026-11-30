const fs = require('node:fs');
const path = require('node:path');
const { MessageFlags } = require('discord.js');
const { DatabaseSync } = require('node:sqlite');

// Balances are per server: the same user has a separate wallet in every
// guild. Stored in data/economy.db next to package.json (gitignored), which
// Pelican keeps across restarts, updates and reinstalls.
const DB_FILE = process.env.ECONOMY_DB || path.join(__dirname, '..', 'data', 'economy.db');

const STARTING_BALANCE = 1000;
const DAILY_AMOUNT = 500;
const DAILY_COOLDOWN_MS = 24 * 60 * 60 * 1000;
const MIN_BET = 10;
const JOB_COOLDOWN_MS = 30 * 60 * 1000;
const JOBS_PER_DAY = 10;
const TIMEZONE = 'Europe/Zurich'; // when the daily /job limit resets
const XP_PER_LEVEL = 10; // one XP per shift
const MAX_JOB_LEVEL = 10;

const JOB_TITLES = [
  'Intern',
  'Dishwasher',
  'Cashier',
  'Delivery Driver',
  'Barista',
  'Mechanic',
  'Electrician',
  'Developer',
  'Manager',
  'CEO',
];

const jobLevel = (xp) => Math.min(MAX_JOB_LEVEL, 1 + Math.floor((xp ?? 0) / XP_PER_LEVEL));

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
// Added after the first release: databases created before /job existed
// don't have this column yet.
const columns = db.prepare('PRAGMA table_info(wallets)').all().map((c) => c.name);
for (const [name, type] of [['last_job', 'INTEGER'], ['job_day', 'TEXT'], ['jobs_today', 'INTEGER'], ['job_xp', 'INTEGER'], ['gamble_won', 'INTEGER'], ['gamble_lost', 'INTEGER'], ['accident_lost', 'INTEGER']]) {
  if (!columns.includes(name)) db.exec(`ALTER TABLE wallets ADD COLUMN ${name} ${type}`);
}

const stmts = {
  ensure: db.prepare('INSERT OR IGNORE INTO wallets (guild_id, user_id, balance) VALUES (?, ?, ?)'),
  get: db.prepare('SELECT balance, last_daily, last_job, job_day, jobs_today, job_xp, gamble_won, gamble_lost, accident_lost FROM wallets WHERE guild_id = ? AND user_id = ?'),
  add: db.prepare('UPDATE wallets SET balance = balance + ? WHERE guild_id = ? AND user_id = ?'),
  // Only succeeds if the wallet can cover it, so a balance can never go negative.
  take: db.prepare('UPDATE wallets SET balance = balance - ? WHERE guild_id = ? AND user_id = ? AND balance >= ?'),
  setDaily: db.prepare('UPDATE wallets SET last_daily = ? WHERE guild_id = ? AND user_id = ?'),
  setJob: db.prepare('UPDATE wallets SET last_job = ?, job_day = ?, jobs_today = ?, job_xp = ? WHERE guild_id = ? AND user_id = ?'),
  top: db.prepare('SELECT user_id, balance FROM wallets WHERE guild_id = ? ORDER BY balance DESC LIMIT ?'),
  addGamble: db.prepare(
    'UPDATE wallets SET gamble_won = IFNULL(gamble_won, 0) + ?, gamble_lost = IFNULL(gamble_lost, 0) + ? WHERE guild_id = ? AND user_id = ?',
  ),
  addAccident: db.prepare('UPDATE wallets SET accident_lost = IFNULL(accident_lost, 0) + ? WHERE guild_id = ? AND user_id = ?'),
  // Net loss = gambling losses - gambling wins + job accidents.
  deleteAll: db.prepare('DELETE FROM wallets'),
  deleteGuild: db.prepare('DELETE FROM wallets WHERE guild_id = ?'),
  deleteUser: db.prepare('DELETE FROM wallets WHERE guild_id = ? AND user_id = ?'),
  biggestLoser: db.prepare(`
    SELECT user_id, balance, net_lost FROM (
      SELECT user_id, balance,
             IFNULL(gamble_lost, 0) - IFNULL(gamble_won, 0) + IFNULL(accident_lost, 0) AS net_lost
      FROM wallets WHERE guild_id = ?
    ) WHERE net_lost > 0 ORDER BY net_lost DESC LIMIT 1
  `),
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

// Calendar day in TIMEZONE, e.g. "2026-11-18".
const dayKey = (now) => new Intl.DateTimeFormat('en-CA', { timeZone: TIMEZONE }).format(now);

// Starts a /job shift if allowed and gives 1 XP. Returns { ok: true, jobsLeft, level, leveledUp, xp },
// { ok: false, reason: 'cooldown', retryAt } or { ok: false, reason: 'limit' }.
function startJob(guildId, userId, now = Date.now()) {
  ensure(guildId, userId);
  const row = stmts.get.get(guildId, userId);
  const today = dayKey(now);
  const done = row.job_day === today ? row.jobs_today ?? 0 : 0;
  if (done >= JOBS_PER_DAY) return { ok: false, reason: 'limit' };
  if (row.last_job != null && now - row.last_job < JOB_COOLDOWN_MS) {
    return { ok: false, reason: 'cooldown', retryAt: row.last_job + JOB_COOLDOWN_MS };
  }
  const xp = (row.job_xp ?? 0) + 1;
  stmts.setJob.run(now, today, done + 1, xp, guildId, userId);
  const level = jobLevel(xp);
  return { ok: true, jobsLeft: JOBS_PER_DAY - done - 1, level, leveledUp: level > jobLevel(xp - 1), xp };
}

// Takes up to `amount`, never more than the wallet holds. Returns what was taken.
function takeUpTo(guildId, userId, amount) {
  const taken = Math.min(amount, getBalance(guildId, userId));
  if (taken > 0) stmts.add.run(-taken, guildId, userId);
  return taken;
}

function top(guildId, limit = 10) {
  return stmts.top.all(guildId, limit);
}

// Call after every finished game with the bet and what was paid back.
function recordGamble(guildId, userId, bet, payout) {
  const diff = payout - bet;
  stmts.addGamble.run(Math.max(diff, 0), Math.max(-diff, 0), guildId, userId);
}

function recordAccident(guildId, userId, amount) {
  stmts.addAccident.run(amount, guildId, userId);
}

function getStats(guildId, userId) {
  ensure(guildId, userId);
  const row = stmts.get.get(guildId, userId);
  const won = row.gamble_won ?? 0;
  const lost = row.gamble_lost ?? 0;
  const accidents = row.accident_lost ?? 0;
  return {
    balance: row.balance,
    won,
    lost,
    accidents,
    netLost: lost - won + accidents,
    jobLevel: jobLevel(row.job_xp),
    jobXp: row.job_xp ?? 0,
  };
}

// Admin resets (used by the console commands). A deleted wallet is
// recreated with the starting balance the next time it's used.
// Each returns how many wallets were removed.
const resetAll = () => Number(stmts.deleteAll.run().changes);
const resetGuild = (guildId) => Number(stmts.deleteGuild.run(guildId).changes);
const resetUser = (guildId, userId) => Number(stmts.deleteUser.run(guildId, userId).changes);

// Member with the highest net loss in the server, or undefined if nobody is down.
function biggestLoser(guildId) {
  return stmts.biggestLoser.get(guildId);
}

function formatCoins(n) {
  return `${n.toLocaleString('en-US')} 🪙`;
}

// Shared by every game: checks the server context and takes the bet up
// front. Replies with the reason and returns false if the bet can't be
// placed, so the caller just returns.
async function placeBet(interaction, amount) {
  if (!interaction.guildId) {
    await interaction.reply({ content: 'Gambling only works in a server.', flags: MessageFlags.Ephemeral });
    return false;
  }
  if (!take(interaction.guildId, interaction.user.id, amount)) {
    const balance = getBalance(interaction.guildId, interaction.user.id);
    await interaction.reply({
      content: `You can't bet ${formatCoins(amount)}, you only have ${formatCoins(balance)}.`,
      flags: MessageFlags.Ephemeral,
    });
    return false;
  }
  return true;
}

module.exports = {
  STARTING_BALANCE,
  DAILY_AMOUNT,
  MIN_BET,
  JOBS_PER_DAY,
  XP_PER_LEVEL,
  MAX_JOB_LEVEL,
  jobLevel,
  JOB_TITLES,
  getBalance,
  add,
  take,
  transfer,
  claimDaily,
  startJob,
  takeUpTo,
  top,
  recordGamble,
  recordAccident,
  getStats,
  biggestLoser,
  resetAll,
  resetGuild,
  resetUser,
  formatCoins,
  placeBet,
};
