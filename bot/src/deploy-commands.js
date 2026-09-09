// Manual/CI override for registering slash commands globally. Not required
// for normal operation -- bot/src/index.js does the same sync automatically
// every time the bot logs in. Useful if you want to force a sync without
// restarting the bot (e.g. right after editing a command).
const { REST, Routes } = require('discord.js');
const config = require('./config');
const { loadCommands } = require('./commandHandler');

const commands = [...loadCommands().values()].map((command) => command.data.toJSON());
const rest = new REST().setToken(config.DISCORD_TOKEN);

(async () => {
  try {
    const application = await rest.get(Routes.oauth2CurrentApplication());
    console.log(`[deploy-commands] registering ${commands.length} global command(s) for ${application.name}...`);
    await rest.put(Routes.applicationCommands(application.id), { body: commands });
    console.log('[deploy-commands] done (global commands can take up to an hour to propagate to all servers)');
  } catch (err) {
    console.error('[deploy-commands] failed:', err);
    process.exit(1);
  }
})();
