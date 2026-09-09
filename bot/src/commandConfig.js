const fs = require('node:fs');
const path = require('node:path');

// Same /data mount as auth.js -- see the comment there for why this is an
// absolute container path rather than one derived from __dirname. Lets
// admins disable individual commands from the dashboard without a
// redeploy, and without waiting on global command re-registration (up to
// an hour to propagate) since disabled commands stay registered with
// Discord -- they're just rejected at execution time.
const CONFIG_FILE = process.env.COMMAND_CONFIG_FILE || '/data/command-config.json';

// Loaded once and kept in memory rather than re-read from disk on every
// interaction -- this module and the API route that mutates it both run in
// the same process, so there's no cross-process cache-invalidation problem,
// just an unnecessary sync disk read in the interaction hot path.
let disabled = loadFromDisk();

function loadFromDisk() {
  try {
    const raw = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
    return new Set(Array.isArray(raw.disabled) ? raw.disabled : []);
  } catch {
    return new Set(); // no file yet, or unreadable -- everything enabled by default
  }
}

function persist() {
  fs.mkdirSync(path.dirname(CONFIG_FILE), { recursive: true });
  fs.writeFileSync(CONFIG_FILE, JSON.stringify({ disabled: [...disabled] }));
}

function isEnabled(commandName) {
  return !disabled.has(commandName);
}

function setEnabled(commandName, enabled) {
  if (enabled) {
    disabled.delete(commandName);
  } else {
    disabled.add(commandName);
  }
  persist();
}

// commandNames: iterable of every known command name, so the dashboard can
// show a toggle for commands that have never been explicitly disabled.
function listStates(commandNames) {
  return [...commandNames].map((name) => ({ name, enabled: !disabled.has(name) }));
}

module.exports = { isEnabled, setEnabled, listStates };
