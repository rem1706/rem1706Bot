const { SlashCommandBuilder, InteractionContextType } = require('discord.js');
const economy = require('../economy');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('betflip')
    .setDescription('Bet coins on a coin flip, double or nothing')
    .addIntegerOption((option) =>
      option.setName('bet').setDescription('Coins to bet').setRequired(true).setMinValue(economy.MIN_BET),
    )
    .addStringOption((option) =>
      option
        .setName('side')
        .setDescription('Heads or tails')
        .setRequired(true)
        .addChoices({ name: 'Heads', value: 'heads' }, { name: 'Tails', value: 'tails' }),
    )
    .setContexts(InteractionContextType.Guild),

  async execute(interaction) {
    const bet = interaction.options.getInteger('bet', true);
    const side = interaction.options.getString('side', true);
    if (!(await economy.placeBet(interaction, bet))) return;

    const result = Math.random() < 0.5 ? 'heads' : 'tails';
    const won = result === side;
    economy.recordGamble(interaction.guildId, interaction.user.id, bet, won ? bet * 2 : 0);
    const balance = won
      ? economy.add(interaction.guildId, interaction.user.id, bet * 2)
      : economy.getBalance(interaction.guildId, interaction.user.id);

    const outcome = won ? `You win ${economy.formatCoins(bet)}!` : `You lose ${economy.formatCoins(bet)}.`;
    await interaction.reply(`🪙 It's **${result}**. ${outcome}\nBalance: ${economy.formatCoins(balance)}`);
  },
};
