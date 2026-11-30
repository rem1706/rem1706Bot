const { Client, GatewayIntentBits, Events, MessageFlags } = require('discord.js');
const config = require('./config');
const { loadCommands } = require('./commandHandler');
const { startConsole } = require('./console');

const client = new Client({
  intents: [GatewayIntentBits.Guilds],
  allowedMentions: { parse: ['users'] },
});
client.commands = loadCommands();

client.once(Events.ClientReady, async (readyClient) => {
  console.log(`[bot] logged in as ${readyClient.user.tag}`);

  // Registers commands globally (available in every server the bot is
  // invited to, plus DMs) so setup needs nothing beyond DISCORD_TOKEN --
  // no per-server IDs to configure. Failures are caught and logged rather
  // than left to crash the process.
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
  } catch (err) {
    console.error(`[commands] error running ${interaction.commandName}:`, err);
    const payload = { content: 'There was an error running that command.', flags: MessageFlags.Ephemeral };
    try {
      if (interaction.replied || interaction.deferred) {
        await interaction.followUp(payload);
      } else {
        await interaction.reply(payload);
      }
    } catch (replyErr) {
      console.error('[commands] could not send the error reply:', replyErr);
    }
  }
});

client.on(Events.Error, (err) => console.error('[bot] client error:', err));
process.on('unhandledRejection', (err) => console.error('[bot] unhandled rejection:', err));

startConsole();

client.login(config.DISCORD_TOKEN).catch((err) => {
  console.error('[bot] login failed:', err);
  process.exit(1);
});
