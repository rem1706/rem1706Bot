const { SlashCommandBuilder } = require('discord.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('ping')
    .setDescription('Check the bot\'s latency'),

  async execute(interaction) {
    await interaction.reply('Pinging...');
    const sent = await interaction.fetchReply();
    const roundTripMs = sent.createdTimestamp - interaction.createdTimestamp;
    await interaction.editReply(
      `Pong! Roundtrip: ${roundTripMs}ms, WebSocket: ${interaction.client.ws.ping}ms`,
    );
  },
};
