const { SlashCommandBuilder } = require('discord.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('roll')
    .setDescription('Roll some dice')
    .addIntegerOption((option) =>
      option.setName('sides').setDescription('Sides per die (default 6)').setMinValue(2).setMaxValue(1000),
    )
    .addIntegerOption((option) =>
      option.setName('count').setDescription('Number of dice (default 1)').setMinValue(1).setMaxValue(20),
    ),

  async execute(interaction) {
    const sides = interaction.options.getInteger('sides') ?? 6;
    const count = interaction.options.getInteger('count') ?? 1;

    const rolls = Array.from({ length: count }, () => 1 + Math.floor(Math.random() * sides));
    const total = rolls.reduce((sum, n) => sum + n, 0);

    const summary = count > 1 ? `${rolls.join(', ')} (total: ${total})` : `${rolls[0]}`;
    await interaction.reply(`🎲 Rolling ${count}d${sides}: ${summary}`);
  },
};
