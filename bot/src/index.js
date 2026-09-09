const { Client, GatewayIntentBits, Events } = require('discord.js');
const config = require('./config');
const { loadCommands } = require('./commandHandler');
const { createApp } = require('./api');

const client = new Client({ intents: [GatewayIntentBits.Guilds] });
client.commands = loadCommands();

const MAX_COMMAND_HISTORY = 20;
const state = { commandHistory: [] };

client.once(Events.ClientReady, async (readyClient) => {
  console.log(`[bot] logged in as ${readyClient.user.tag}`);

  // Registers commands globally (available in every server the bot is
  // invited to, plus DMs) so setup needs nothing beyond DISCORD_TOKEN --
  // no per-server IDs to configure. Failure here shouldn't take down the
  // API/dashboard, so it's caught and logged rather than left to crash
  // the process.
  try {
    const commands = [...readyClient.commands.values()].map((command) => command.data.toJSON());
    await readyClient.application.commands.set(commands);
    console.log(`[bot] synced ${commands.length} global command(s)`);
  } catch (err) {
    console.error('[bot] failed to sync commands:', err);
  }
});

client.on(Events.InteractionCreate, async (interaction) => {
  if (!interaction.isChatInputCommand()) return;

  const command = client.commands.get(interaction.commandName);
  if (!command) return;

  try {
    await command.execute(interaction);
    state.commandHistory.unshift({
      name: interaction.commandName,
      user: interaction.user.tag,
      at: new Date().toISOString(),
    });
    state.commandHistory.length = Math.min(state.commandHistory.length, MAX_COMMAND_HISTORY);
  } catch (err) {
    console.error(`[commands] error running ${interaction.commandName}:`, err);
    const payload = { content: 'There was an error running that command.', ephemeral: true };
    if (interaction.replied || interaction.deferred) {
      await interaction.followUp(payload);
    } else {
      await interaction.reply(payload);
    }
  }
});

const app = createApp(client, state, config);
app.listen(config.API_PORT, config.API_HOST, () => {
  console.log(`[api] listening on http://${config.API_HOST}:${config.API_PORT}`);
});

client.login(config.DISCORD_TOKEN);
