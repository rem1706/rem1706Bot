const { SlashCommandBuilder, MessageFlags, InteractionContextType } = require('discord.js');
const economy = require('../economy');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('give')
    .setDescription('Send coins to another member')
    .addUserOption((option) => option.setName('user').setDescription('Who gets the coins').setRequired(true))
    .addIntegerOption((option) =>
      option.setName('amount').setDescription('How many coins').setRequired(true).setMinValue(1),
    )
    .setContexts(InteractionContextType.Guild),

  async execute(interaction) {
    const target = interaction.options.getUser('user', true);
    const amount = interaction.options.getInteger('amount', true);

    if (target.id === interaction.user.id) {
      await interaction.reply({ content: 'You can\'t give coins to yourself.', flags: MessageFlags.Ephemeral });
      return;
    }
    if (target.bot) {
      await interaction.reply({ content: 'Bots don\'t have wallets.', flags: MessageFlags.Ephemeral });
      return;
    }
    if (!economy.transfer(interaction.guildId, interaction.user.id, target.id, amount)) {
      const balance = economy.getBalance(interaction.guildId, interaction.user.id);
      await interaction.reply({ content: `You only have ${economy.formatCoins(balance)}.`, flags: MessageFlags.Ephemeral });
      return;
    }
    await interaction.reply(`💸 ${interaction.user} gave ${target} ${economy.formatCoins(amount)}.`);
  },
};
