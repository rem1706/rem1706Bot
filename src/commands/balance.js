const { SlashCommandBuilder, MessageFlags, InteractionContextType } = require('discord.js');
const economy = require('../economy');
const shop = require('../shop');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('balance')
    .setDescription('Show your coins and stats (or someone else\'s) in this server')
    .addUserOption((option) => option.setName('user').setDescription('Whose balance to show'))
    .setContexts(InteractionContextType.Guild),

  async execute(interaction) {
    const user = interaction.options.getUser('user') ?? interaction.user;
    if (user.bot) {
      await interaction.reply({ content: 'Bots don\'t have wallets.', flags: MessageFlags.Ephemeral });
      return;
    }
    const s = economy.getStats(interaction.guildId, user.id);
    const who = user.id === interaction.user.id ? 'You have' : `${user} has`;
    const net = s.won - s.lost;
    const lines = [
      `💰 ${who} ${economy.formatCoins(s.balance)}`,
      `💼 Job: Lvl ${s.jobLevel} ${economy.JOB_TITLES[s.jobLevel - 1]} (${s.jobXp} XP)`,
      `🎲 Gambling: won ${economy.formatCoins(s.won)}, lost ${economy.formatCoins(s.lost)} (net ${net >= 0 ? '+' : '-'}${economy.formatCoins(Math.abs(net))})`,
      `🚑 Job accidents: ${economy.formatCoins(s.accidents)}`,
      `⭐ Luck level: ${s.luck}/${shop.LUCK.max}`,
      ...shop.activeEffects(interaction.guildId, user.id),
    ];
    await interaction.reply({ content: lines.join('\n'), allowedMentions: { parse: [] } });
  },
};
