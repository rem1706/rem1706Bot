const { SlashCommandBuilder } = require('discord.js');
const { formatDuration } = require('../duration');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('uptime')
    .setDescription('Show how long the bot has been running'),

  async execute(interaction) {
    await interaction.reply(`**Uptime:** ${formatDuration(process.uptime() * 1000)}`);
  },
};
