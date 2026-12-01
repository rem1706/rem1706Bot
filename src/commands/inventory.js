const { SlashCommandBuilder, MessageFlags, InteractionContextType } = require('discord.js');
const economy = require('../economy');
const shop = require('../shop');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('inventory')
    .setDescription('Show your items and active effects')
    .setContexts(InteractionContextType.Guild),

  async execute(interaction) {
    const { guildId } = interaction;
    const userId = interaction.user.id;
    const items = economy.getItems(guildId, userId).map((row) => `${shop.label(shop.byId.get(row.item))} × ${row.qty}`);
    const effects = shop.activeEffects(guildId, userId);
    const lines = [
      '🎒 **Inventory**',
      ...(items.length ? items : ['Empty. Check `/shop view`.']),
      '',
      `⭐ Luck level: ${economy.getStats(guildId, userId).luck}/${shop.LUCK.max}`,
      '**Active**',
      ...(effects.length ? effects : ['Nothing']),
    ];
    await interaction.reply({ content: lines.join('\n'), flags: MessageFlags.Ephemeral });
  },
};
