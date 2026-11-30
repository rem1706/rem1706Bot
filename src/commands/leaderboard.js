const { SlashCommandBuilder, InteractionContextType } = require('discord.js');
const economy = require('../economy');

const MEDALS = ['🥇', '🥈', '🥉'];

module.exports = {
  data: new SlashCommandBuilder()
    .setName('leaderboard')
    .setDescription('Top 10 richest members in this server')
    .setContexts(InteractionContextType.Guild),

  async execute(interaction) {
    const rows = economy.top(interaction.guildId, 10);
    if (rows.length === 0) {
      await interaction.reply('Nobody has any coins yet. Try `/daily`.');
      return;
    }
    const lines = rows.map(
      (row, i) => `${MEDALS[i] ?? `**${i + 1}.**`} <@${row.user_id}> — ${economy.formatCoins(row.balance)}`,
    );
    // Mentions render as names but don't ping anyone.
    await interaction.reply({ content: `🏆 **Leaderboard**\n${lines.join('\n')}`, allowedMentions: { parse: [] } });
  },
};
