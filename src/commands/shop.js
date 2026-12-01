const { SlashCommandBuilder, MessageFlags, InteractionContextType } = require('discord.js');
const economy = require('../economy');
const shop = require('../shop');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('shop')
    .setDescription('Browse and buy from today\'s shop')
    .addSubcommand((sub) => sub.setName('view').setDescription('Show today\'s items'))
    .addSubcommand((sub) =>
      sub
        .setName('buy')
        .setDescription('Buy an item from today\'s shop')
        .addStringOption((option) =>
          option
            .setName('item')
            .setDescription('What to buy')
            .setRequired(true)
            .addChoices(...shop.ITEMS.map((item) => ({ name: shop.label(item), value: item.id }))),
        ),
    )
    .setContexts(InteractionContextType.Guild),

  async execute(interaction) {
    const { guildId } = interaction;
    const userId = interaction.user.id;

    if (interaction.options.getSubcommand() === 'buy') {
      const result = shop.buy(guildId, userId, interaction.options.getString('item', true));
      await interaction.reply({ content: result.text, flags: result.ok ? undefined : MessageFlags.Ephemeral });
      return;
    }
    const lines = shop.dailyItems(guildId).map((item) => {
      const price = shop.priceFor(guildId, userId, item);
      const cost = price === undefined ? 'maxed' : economy.formatCoins(price);
      const limit = item.limit ? `, ${item.limit}/day` : '';
      return `**${shop.label(item)}**: ${cost}${limit}\n${item.description}`;
    });
    await interaction.reply({
      content: `🛒 **Today's shop** (changes at midnight Swiss time)\n${lines.join('\n')}`,
      flags: MessageFlags.Ephemeral,
    });
  },
};
