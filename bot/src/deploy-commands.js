const { REST, Routes } = require('discord.js');
const config = require('./config');
const { loadCommands } = require('./commandHandler');

if (!config.CLIENT_ID || !config.GUILD_ID) {
  console.error('CLIENT_ID and GUILD_ID are required to deploy commands (set them in bot/.env)');
  process.exit(1);
}

const commands = [...loadCommands().values()].map((command) => command.data.toJSON());
const rest = new REST().setToken(config.DISCORD_TOKEN);

(async () => {
  try {
    console.log(`[deploy-commands] registering ${commands.length} command(s) to guild ${config.GUILD_ID}...`);
    await rest.put(Routes.applicationGuildCommands(config.CLIENT_ID, config.GUILD_ID), { body: commands });
    console.log('[deploy-commands] done');
  } catch (err) {
    console.error('[deploy-commands] failed:', err);
    process.exit(1);
  }
})();
