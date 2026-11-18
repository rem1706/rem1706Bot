const readline = require('node:readline');
const economy = require('./economy');

// Admin commands typed into the server console (Pelican's console input
// goes to this process's stdin). Nobody on Discord can reach these.

const CONFIRM_TIMEOUT_MS = 30_000;
const log = (msg) => console.log(`[console] ${msg}`);

const HELP = [
  'help                          list commands',
  'reset all                     wipe every wallet in every server (asks to confirm)',
  'reset server <guildId>        wipe one server\'s economy',
  'reset user <guildId> <userId> reset one person to the starting balance',
  'give <guildId> <userId> <amt> add coins (negative amount takes, never below 0)',
  'stats <guildId>               top 5 + biggest loser for a server',
].join('\n');

let pendingConfirm = null; // { action, expires }

function handle(line) {
  const [cmd, ...args] = line.trim().split(/\s+/);
  if (!cmd) return;

  if (cmd === 'confirm') {
    if (!pendingConfirm || Date.now() > pendingConfirm.expires) {
      pendingConfirm = null;
      log('nothing to confirm');
      return;
    }
    const { action } = pendingConfirm;
    pendingConfirm = null;
    action();
    return;
  }
  pendingConfirm = null; // any other command cancels a pending confirm

  switch (cmd) {
    case 'help':
      console.log(HELP);
      return;

    case 'reset': {
      const [scope, guildId, userId] = args;
      if (scope === 'all') {
        pendingConfirm = {
          action: () => log(`wiped ${economy.resetAll()} wallet(s) in all servers`),
          expires: Date.now() + CONFIRM_TIMEOUT_MS,
        };
        log('this wipes EVERY wallet in EVERY server and can\'t be undone. Type "confirm" within 30s.');
        return;
      }
      if (scope === 'server' && guildId) {
        log(`wiped ${economy.resetGuild(guildId)} wallet(s) in server ${guildId}`);
        return;
      }
      if (scope === 'user' && guildId && userId) {
        const removed = economy.resetUser(guildId, userId);
        log(removed ? `reset ${userId} in ${guildId}` : `${userId} has no wallet in ${guildId}`);
        return;
      }
      log('usage: reset all | reset server <guildId> | reset user <guildId> <userId>');
      return;
    }

    case 'give': {
      const [guildId, userId, rawAmount] = args;
      const amount = Number(rawAmount);
      if (!guildId || !userId || !Number.isInteger(amount) || amount === 0) {
        log('usage: give <guildId> <userId> <amount>   (whole number, negative to take)');
        return;
      }
      if (amount > 0) {
        economy.add(guildId, userId, amount);
        log(`gave ${amount}, ${userId} now has ${economy.getBalance(guildId, userId)}`);
      } else {
        const taken = economy.takeUpTo(guildId, userId, -amount);
        log(`took ${taken}, ${userId} now has ${economy.getBalance(guildId, userId)}`);
      }
      return;
    }

    case 'stats': {
      const [guildId] = args;
      if (!guildId) {
        log('usage: stats <guildId>');
        return;
      }
      const top = economy.top(guildId, 5);
      if (top.length === 0) {
        log(`no wallets in server ${guildId}`);
        return;
      }
      log(`top 5 in ${guildId}:`);
      top.forEach((row, i) => console.log(`  ${i + 1}. ${row.user_id}  ${row.balance}`));
      const loser = economy.biggestLoser(guildId);
      log(loser ? `biggest loser: ${loser.user_id}, net lost ${loser.net_lost}` : 'nobody is down money');
      return;
    }

    default:
      log(`unknown command "${cmd}", type "help"`);
  }
}

function startConsole() {
  const rl = readline.createInterface({ input: process.stdin, terminal: false });
  rl.on('line', (line) => {
    try {
      handle(line);
    } catch (err) {
      log(`error: ${err.message}`);
    }
  });
  log('ready, type "help" for admin commands');
}

module.exports = { startConsole, handle };
