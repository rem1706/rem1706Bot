const { Client, GatewayIntentBits, Events } = require('discord.js');
const config = require('./config');
const { loadCommands } = require('./commandHandler');
const commandConfig = require('./commandConfig');
const { createApp } = require('./api');

const client = new Client({ intents: [GatewayIntentBits.Guilds] });
client.commands = loadCommands();

const MAX_COMMAND_HISTORY = 30;
const MAX_LATENCY_HISTORY = 60;
const LATENCY_SAMPLE_INTERVAL_MS = 30_000;
const state = { commandHistory: [], latencyHistory: [] };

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

  // Feeds the dashboard's latency sparkline -- sampled independently of
  // dashboard polling so the history exists (and keeps growing) even with
  // no one looking at the dashboard.
  const sampleLatency = () => {
    // ws.ping is -1 until the first heartbeat ack lands (e.g. right at
    // ClientReady) -- skip those so the sparkline never plots a fake spike.
    if (readyClient.ws.ping < 0) return;
    state.latencyHistory.push({ at: new Date().toISOString(), ms: readyClient.ws.ping });
    state.latencyHistory.splice(0, state.latencyHistory.length - MAX_LATENCY_HISTORY);
  };
  sampleLatency();
  setInterval(sampleLatency, LATENCY_SAMPLE_INTERVAL_MS);
});

client.on(Events.InteractionCreate, async (interaction) => {
  if (!interaction.isChatInputCommand()) return;

  const command = client.commands.get(interaction.commandName);
  if (!command) return;

  if (!commandConfig.isEnabled(interaction.commandName, interaction.guildId)) {
    await interaction.reply({ content: 'This command is currently disabled by an admin.', ephemeral: true });
    return;
  }

  try {
    await command.execute(interaction);
    state.commandHistory.unshift({
      name: interaction.commandName,
      user: interaction.user.tag,
      at: new Date().toISOString(),
      guildId: interaction.guildId,
      guildName: interaction.guild?.name ?? null,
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
