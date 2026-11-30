const { SlashCommandBuilder, InteractionContextType } = require('discord.js');
const economy = require('../economy');

// {user}, {lost} and {coins} get filled in.
const LINES = [
  '🔔 Shame! Shame! Shame! {user} has thrown away {lost}.',
  '📉 Behold the biggest loser in the server: {user}, down {lost}.',
  '🪦 Here lies {lost} of {user}\'s money. Gone but not forgotten.',
  '🎰 The casino thanks {user} for their generous donation of {lost}.',
  '🧾 Financial advisors hate {user}. Total losses: {lost}.',
  '🍜 {user} lost {lost} and is now living on instant noodles.',
];

module.exports = {
  data: new SlashCommandBuilder()
    .setName('shame')
    .setDescription('Publicly shame whoever has lost the most coins in this server')
    .setContexts(InteractionContextType.Guild),

  async execute(interaction) {
    const loser = economy.biggestLoser(interaction.guildId);
    if (!loser) {
      await interaction.reply('Nobody is down money yet. Give it time. 🎰');
      return;
    }
    const s = economy.getStats(interaction.guildId, loser.user_id);
    const line = LINES[Math.floor(Math.random() * LINES.length)]
      .replace('{user}', `<@${loser.user_id}>`)
      .replace('{lost}', economy.formatCoins(s.netLost));
    const details = [
      `🎲 Gambling: won ${economy.formatCoins(s.won)}, lost ${economy.formatCoins(s.lost)}`,
      `🚑 Job accidents: ${economy.formatCoins(s.accidents)}`,
      `💰 Left: ${economy.formatCoins(s.balance)}`,
    ].join('\n');
    // Shows their name without pinging them.
    await interaction.reply({ content: `${line}\n${details}`, allowedMentions: { parse: [] } });
  },
};
