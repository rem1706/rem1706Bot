const { SlashCommandBuilder, time, TimestampStyles, MessageFlags, InteractionContextType } = require('discord.js');
const economy = require('../economy');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('daily')
    .setDescription(`Claim ${economy.DAILY_AMOUNT} free coins once every 24 hours`)
    .setContexts(InteractionContextType.Guild),

  async execute(interaction) {
    const result = economy.claimDaily(interaction.guildId, interaction.user.id);
    if (!result.ok) {
      const retry = time(Math.ceil(result.retryAt / 1000), TimestampStyles.RelativeTime);
      await interaction.reply({ content: `⏳ Already claimed. Come back ${retry}.`, flags: MessageFlags.Ephemeral });
      return;
    }
    await interaction.reply(
      `🎁 +${economy.formatCoins(economy.DAILY_AMOUNT)}! You now have ${economy.formatCoins(result.balance)}.`,
    );
  },
};
