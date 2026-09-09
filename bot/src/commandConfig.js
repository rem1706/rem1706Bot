const fs = require('node:fs');
const path = require('node:path');

// Same /data mount as auth.js -- see the comment there for why this is an
// absolute container path rather than one derived from __dirname. Lets
// admins disable individual commands **per server** from the dashboard
// without a redeploy, and without waiting on global command
// re-registration (up to an hour to propagate) since disabled commands
// stay registered with Discord -- they're just rejected at execution time.
const CONFIG_FILE = process.env.COMMAND_CONFIG_FILE || '/data/command-config.json';

// Loaded once and kept in memory rather than re-read from disk on every
// interaction -- this module and the API route that mutates it both run in
// the same process, so there's no cross-process cache-invalidation problem,
// just an unnecessary sync disk read in the interaction hot path.
// Shape: { [guildId]: string[] of disabled command names }
let disabledByGuild = loadFromDisk();

function loadFromDisk() {
  try {
    const raw = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
    const out = {};
    for (const [guildId, names] of Object.entries(raw.guilds ?? {})) {
      if (Array.isArray(names)) out[guildId] = new Set(names);
    }
    return out;
  } catch {
    return {}; // no file yet, or unreadable -- everything enabled by default
  }
}

function persist() {
  fs.mkdirSync(path.dirname(CONFIG_FILE), { recursive: true });
  const guilds = Object.fromEntries(
    Object.entries(disabledByGuild).map(([guildId, set]) => [guildId, [...set]]),
  );
  fs.writeFileSync(CONFIG_FILE, JSON.stringify({ guilds }));
}

// guildId is null for DMs -- commands are never per-guild-disabled there
// (moderation commands are unusable in DMs regardless via
// setDMPermission(false); everything else just stays enabled).
function isEnabled(commandName, guildId) {
  if (!guildId) return true;
  return !disabledByGuild[guildId]?.has(commandName);
}

function setEnabled(commandName, guildId, enabled) {
  if (!guildId) return;
  const set = disabledByGuild[guildId] ?? (disabledByGuild[guildId] = new Set());
  if (enabled) {
    set.delete(commandName);
  } else {
    set.add(commandName);
  }
  persist();
}

// commandNames: iterable of every known command name, so the dashboard can
// show a toggle for commands that have never been explicitly disabled in
// this guild.
function listStates(commandNames, guildId) {
  const disabled = guildId ? disabledByGuild[guildId] : null;
  return [...commandNames].map((name) => ({ name, enabled: !disabled?.has(name) }));
}

module.exports = { isEnabled, setEnabled, listStates };
