const { SlashCommandBuilder, MessageFlags, InteractionContextType } = require('discord.js');
const shop = require('../shop');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('use')
    .setDescription('Use an item from your inventory')
    .addStringOption((option) =>
      option
        .setName('item')
        .setDescription('Which item')
        .setRequired(true)
        .addChoices(...shop.ITEMS.filter((item) => !item.permanent).map((item) => ({ name: shop.label(item), value: item.id }))),
    )
    .addUserOption((option) => option.setName('user').setDescription('Who to prank'))
    .setContexts(InteractionContextType.Guild),

  async execute(interaction) {
    const target = interaction.options.getUser('user');
    const result = shop.use(interaction.guildId, interaction.user.id, interaction.options.getString('item', true), target);
    if (!result.ok) {
      await interaction.reply({ content: result.text, flags: MessageFlags.Ephemeral });
      return;
    }
    await interaction.reply({ content: result.text, allowedMentions: { users: target ? [target.id] : [] } });
  },
};
