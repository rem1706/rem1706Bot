const fs = require('node:fs');
const path = require('node:path');
const { MessageFlags } = require('discord.js');
const { DatabaseSync } = require('node:sqlite');

// Balances are per server: the same user has a separate wallet in every
// guild. Stored in data/economy.db next to package.json (gitignored), which
// Pelican keeps across restarts, updates and reinstalls.
const DB_FILE = process.env.ECONOMY_DB || path.join(__dirname, '..', 'data', 'economy.db');

const OLD_DB_FILE = process.env.BOT_DB || path.join(__dirname, '..', 'data', 'bot.db');

const STARTING_BALANCE = 1000;
const DAILY_AMOUNT = 500;
const DAILY_COOLDOWN_MS = 24 * 60 * 60 * 1000;
const MIN_BET = 10;
const JOB_COOLDOWN_MS = 30 * 60 * 1000;
const JOBS_PER_DAY = 10;
const OVERTIME_SHIFTS = 3;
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
for (const [name, type] of [['last_job', 'INTEGER'], ['job_day', 'TEXT'], ['jobs_today', 'INTEGER'], ['job_xp', 'INTEGER'], ['gamble_won', 'INTEGER'], ['gamble_lost', 'INTEGER'], ['accident_lost', 'INTEGER'], ['luck', 'INTEGER'], ['job_ready_at', 'INTEGER']]) {
  if (!columns.includes(name)) db.exec(`ALTER TABLE wallets ADD COLUMN ${name} ${type}`);
}

db.exec(`
  CREATE TABLE IF NOT EXISTS inventory (
    guild_id TEXT NOT NULL, user_id TEXT NOT NULL, item TEXT NOT NULL, qty INTEGER NOT NULL,
    PRIMARY KEY (guild_id, user_id, item)
  );
  CREATE TABLE IF NOT EXISTS effects (
    guild_id TEXT NOT NULL, user_id TEXT NOT NULL, effect TEXT NOT NULL, charges INTEGER, expires_at INTEGER, data TEXT,
    PRIMARY KEY (guild_id, user_id, effect)
  );
  CREATE TABLE IF NOT EXISTS purchases (
    guild_id TEXT NOT NULL, user_id TEXT NOT NULL, item TEXT NOT NULL, day TEXT NOT NULL, count INTEGER NOT NULL,
    PRIMARY KEY (guild_id, user_id, item, day)
  );
  CREATE TABLE IF NOT EXISTS prank_hits (
    guild_id TEXT NOT NULL, user_id TEXT NOT NULL, day TEXT NOT NULL, count INTEGER NOT NULL,
    PRIMARY KEY (guild_id, user_id, day)
  );
  CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT)
`);

const USER_TABLES = ['wallets', 'inventory', 'effects', 'purchases', 'prank_hits'];

const stmts = {
  ensure: db.prepare('INSERT OR IGNORE INTO wallets (guild_id, user_id, balance) VALUES (?, ?, ?)'),
  get: db.prepare('SELECT balance, last_daily, last_job, job_day, jobs_today, job_xp, gamble_won, gamble_lost, accident_lost, luck, job_ready_at FROM wallets WHERE guild_id = ? AND user_id = ?'),
  add: db.prepare('UPDATE wallets SET balance = balance + ? WHERE guild_id = ? AND user_id = ?'),
  // Only succeeds if the wallet can cover it, so a balance can never go negative.
  take: db.prepare('UPDATE wallets SET balance = balance - ? WHERE guild_id = ? AND user_id = ? AND balance >= ?'),
  setDaily: db.prepare('UPDATE wallets SET last_daily = ? WHERE guild_id = ? AND user_id = ?'),
  setJob: db.prepare('UPDATE wallets SET last_job = ?, job_day = ?, jobs_today = ?, job_xp = ?, job_ready_at = ? WHERE guild_id = ? AND user_id = ?'),
  top: db.prepare('SELECT user_id, balance FROM wallets WHERE guild_id = ? ORDER BY balance DESC LIMIT ?'),
  addGamble: db.prepare(
    'UPDATE wallets SET gamble_won = IFNULL(gamble_won, 0) + ?, gamble_lost = IFNULL(gamble_lost, 0) + ? WHERE guild_id = ? AND user_id = ?',
  ),
  addAccident: db.prepare('UPDATE wallets SET accident_lost = IFNULL(accident_lost, 0) + ? WHERE guild_id = ? AND user_id = ?'),
  setReady: db.prepare('UPDATE wallets SET job_ready_at = ? WHERE guild_id = ? AND user_id = ?'),
  setLuck: db.prepare('UPDATE wallets SET luck = ? WHERE guild_id = ? AND user_id = ?'),
  items: db.prepare('SELECT item, qty FROM inventory WHERE guild_id = ? AND user_id = ? AND qty > 0'),
  addItem: db.prepare(
    'INSERT INTO inventory (guild_id, user_id, item, qty) VALUES (?, ?, ?, 1) ON CONFLICT DO UPDATE SET qty = qty + 1',
  ),
  takeItem: db.prepare('UPDATE inventory SET qty = qty - 1 WHERE guild_id = ? AND user_id = ? AND item = ? AND qty > 0'),
  getEffect: db.prepare('SELECT charges, expires_at, data FROM effects WHERE guild_id = ? AND user_id = ? AND effect = ?'),
  setEffect: db.prepare(
    'INSERT OR REPLACE INTO effects (guild_id, user_id, effect, charges, expires_at, data) VALUES (?, ?, ?, ?, ?, ?)',
  ),
  useCharge: db.prepare('UPDATE effects SET charges = charges - 1 WHERE guild_id = ? AND user_id = ? AND effect = ?'),
  deleteEffect: db.prepare('DELETE FROM effects WHERE guild_id = ? AND user_id = ? AND effect = ?'),
  bought: db.prepare('SELECT count FROM purchases WHERE guild_id = ? AND user_id = ? AND item = ? AND day = ?'),
  addPurchase: db.prepare(
    'INSERT INTO purchases (guild_id, user_id, item, day, count) VALUES (?, ?, ?, ?, 1) ON CONFLICT DO UPDATE SET count = count + 1',
  ),
  pranked: db.prepare('SELECT count FROM prank_hits WHERE guild_id = ? AND user_id = ? AND day = ?'),
  addPrank: db.prepare(
    'INSERT INTO prank_hits (guild_id, user_id, day, count) VALUES (?, ?, ?, 1) ON CONFLICT DO UPDATE SET count = count + 1',
  ),
  // Net loss = gambling losses - gambling wins + job accidents.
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

function transaction(fn) {
  db.exec('BEGIN');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

function getEffect(guildId, userId, effect, now = Date.now()) {
  const row = stmts.getEffect.get(guildId, userId, effect);
  if (!row) return null;
  if ((row.expires_at != null && row.expires_at <= now) || (row.charges != null && row.charges <= 0)) {
    stmts.deleteEffect.run(guildId, userId, effect);
    return null;
  }
  return row;
}

function setEffect(guildId, userId, effect, { charges = null, expiresAt = null, data = null } = {}) {
  stmts.setEffect.run(guildId, userId, effect, charges, expiresAt, data);
}

function useCharge(guildId, userId, effect) {
  if (!getEffect(guildId, userId, effect)) return false;
  stmts.useCharge.run(guildId, userId, effect);
  getEffect(guildId, userId, effect);
  return true;
}

const getItems = (guildId, userId) => stmts.items.all(guildId, userId);
const addItem = (guildId, userId, item) => stmts.addItem.run(guildId, userId, item);
const takeItem = (guildId, userId, item) => stmts.takeItem.run(guildId, userId, item).changes === 1;
const bought = (guildId, userId, item, day) => stmts.bought.get(guildId, userId, item, day)?.count ?? 0;
const addPurchase = (guildId, userId, item, day) => stmts.addPurchase.run(guildId, userId, item, day);
const pranked = (guildId, userId, day) => stmts.pranked.get(guildId, userId, day)?.count ?? 0;
const addPrank = (guildId, userId, day) => stmts.addPrank.run(guildId, userId, day);

function setLuck(guildId, userId, level) {
  ensure(guildId, userId);
  stmts.setLuck.run(level, guildId, userId);
}

const readyAt = (row) => row.job_ready_at ?? (row.last_job == null ? 0 : row.last_job + JOB_COOLDOWN_MS);
const jobsDone = (row, now) => (row.job_day === dayKey(now) ? row.jobs_today ?? 0 : 0);
const jobLimit = (guildId, userId, now) =>
  JOBS_PER_DAY + (getEffect(guildId, userId, 'overtime', now)?.data === dayKey(now) ? OVERTIME_SHIFTS : 0);

function isWaiting(guildId, userId, now = Date.now()) {
  ensure(guildId, userId);
  const row = stmts.get.get(guildId, userId);
  return readyAt(row) > now && jobsDone(row, now) < jobLimit(guildId, userId, now);
}

const skipWait = (guildId, userId, now = Date.now()) => stmts.setReady.run(now, guildId, userId);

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

// Returns { ok: true, amount, balance } or { ok: false, retryAt } (ms timestamp).
function claimDaily(guildId, userId, now = Date.now()) {
  ensure(guildId, userId);
  const { last_daily: last } = stmts.get.get(guildId, userId);
  if (last != null && now - last < DAILY_COOLDOWN_MS) {
    return { ok: false, retryAt: last + DAILY_COOLDOWN_MS };
  }
  stmts.setDaily.run(now, guildId, userId);
  const amount = useCharge(guildId, userId, 'voucher') ? DAILY_AMOUNT * 2 : DAILY_AMOUNT;
  return { ok: true, amount, balance: add(guildId, userId, amount) };
}

// Calendar day in TIMEZONE, e.g. "2026-11-18".
const dayKey = (now) => new Intl.DateTimeFormat('en-CA', { timeZone: TIMEZONE }).format(now);

// Starts a /job shift if allowed and gives XP. Returns { ok: true, jobsLeft, limit, level, leveledUp, xp },
// { ok: false, reason: 'cooldown', retryAt } or { ok: false, reason: 'limit', limit }.
function startJob(guildId, userId, now = Date.now()) {
  ensure(guildId, userId);
  const row = stmts.get.get(guildId, userId);
  const done = jobsDone(row, now);
  const limit = jobLimit(guildId, userId, now);
  if (done >= limit) return { ok: false, reason: 'limit', limit };
  if (readyAt(row) > now) return { ok: false, reason: 'cooldown', retryAt: readyAt(row) };
  const previousXp = row.job_xp ?? 0;
  const xp = previousXp + (useCharge(guildId, userId, 'manual') ? 2 : 1);
  let wait = JOB_COOLDOWN_MS;
  if (useCharge(guildId, userId, 'coldcoffee')) wait *= 2;
  else if (useCharge(guildId, userId, 'thermos')) wait /= 2;
  stmts.setJob.run(now, dayKey(now), done + 1, xp, now + wait, guildId, userId);
  const level = jobLevel(xp);
  return { ok: true, jobsLeft: limit - done - 1, limit, level, leveledUp: level > jobLevel(previousXp), xp };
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
    luck: row.luck ?? 0,
  };
}

// Admin resets (used by the console commands). A deleted wallet is
// recreated with the starting balance the next time it's used.
// Each returns how many wallets were removed.
function reset(where, ...params) {
  return transaction(() => {
    const [wallets] = USER_TABLES.map((table) => db.prepare(`DELETE FROM ${table} ${where}`).run(...params));
    return Number(wallets.changes);
  });
}
const resetAll = () => reset('');
const resetGuild = (guildId) => reset('WHERE guild_id = ?', guildId);
const resetUser = (guildId, userId) => reset('WHERE guild_id = ? AND user_id = ?', guildId, userId);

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

function importOldDatabase() {
  if (!fs.existsSync(OLD_DB_FILE) || db.prepare("SELECT 1 FROM meta WHERE key = 'imported_bot_db'").get()) return;
  const old = new DatabaseSync(OLD_DB_FILE, { readOnly: true });
  try {
    const wallets = old.prepare('SELECT guild_id, user_id, balance, last_daily, won, lost FROM wallets').all();
    const stakes = old
      .prepare(
        "SELECT b.guild_id, e.user_id, e.bet_id, e.amount FROM bet_entries e JOIN bets b ON b.id = e.bet_id WHERE b.status = 'open'",
      )
      .all();
    transaction(() => {
      const upsert = db.prepare(`
        INSERT INTO wallets (guild_id, user_id, balance, last_daily, gamble_won, gamble_lost) VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT (guild_id, user_id) DO UPDATE SET
          balance = excluded.balance, last_daily = excluded.last_daily,
          gamble_won = excluded.gamble_won, gamble_lost = excluded.gamble_lost
      `);
      for (const w of wallets) upsert.run(w.guild_id, w.user_id, w.balance, w.last_daily, w.won, w.lost);
      for (const stake of stakes) add(stake.guild_id, stake.user_id, stake.amount);
      db.prepare("INSERT INTO meta (key, value) VALUES ('imported_bot_db', ?)").run(new Date().toISOString());
    });
    const refunded = stakes.reduce((sum, stake) => sum + stake.amount, 0);
    const bets = new Set(stakes.map((stake) => stake.bet_id)).size;
    console.log(`[economy] imported ${wallets.length} wallet(s) from bot.db, refunded ${refunded} coins from ${bets} open bet(s)`);
  } finally {
    old.close();
  }
}

importOldDatabase();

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
  dayKey,
  transaction,
  getEffect,
  setEffect,
  useCharge,
  getItems,
  addItem,
  takeItem,
  bought,
  addPurchase,
  pranked,
  addPrank,
  setLuck,
  isWaiting,
  skipWait,
};
