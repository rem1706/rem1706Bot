const fs = require('node:fs');
const path = require('node:path');
const { Collection } = require('discord.js');

const COMMANDS_DIR = path.join(__dirname, 'commands');

// Auto-loads every file in commands/ that exports { data, execute }.
// Adding a new slash command only requires dropping a new file in here.
function loadCommands() {
  const commands = new Collection();
  const files = fs.readdirSync(COMMANDS_DIR).filter((file) => file.endsWith('.js'));

  for (const file of files) {
    const command = require(path.join(COMMANDS_DIR, file));
    if (!command?.data || !command?.execute) {
      console.warn(`[commands] skipping ${file}: missing "data" or "execute" export`);
      continue;
    }
    commands.set(command.data.name, command);
  }

  return commands;
}

module.exports = { loadCommands };
