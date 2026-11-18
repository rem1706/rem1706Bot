const { SlashCommandBuilder } = require('discord.js');
const economy = require('../economy');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('balance')
    .setDescription('Show your coins (or someone else\'s) in this server')
    .addUserOption((option) => option.setName('user').setDescription('Whose balance to show'))
    .setDMPermission(false),

  async execute(interaction) {
    const user = interaction.options.getUser('user') ?? interaction.user;
    if (user.bot) {
      await interaction.reply({ content: 'Bots don\'t have wallets.', ephemeral: true });
      return;
    }
    const balance = economy.getBalance(interaction.guildId, user.id);
    const who = user.id === interaction.user.id ? 'You have' : `${user} has`;
    await interaction.reply({ content: `💰 ${who} ${economy.formatCoins(balance)}`, allowedMentions: { parse: [] } });
  },
};
