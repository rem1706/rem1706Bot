const { SlashCommandBuilder, MessageFlags } = require('discord.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('choose')
    .setDescription('Pick randomly from a list of options')
    .addStringOption((option) =>
      option
        .setName('options')
        .setDescription('Options separated by commas (e.g. "pizza, tacos, sushi")')
        .setRequired(true)
        .setMaxLength(1500),
    ),

  async execute(interaction) {
    const raw = interaction.options.getString('options', true);
    const choices = raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    if (choices.length < 2) {
      await interaction.reply({ content: 'Give me at least two options, separated by commas.', flags: MessageFlags.Ephemeral });
      return;
    }

    const pick = choices[Math.floor(Math.random() * choices.length)];
    await interaction.reply(`🎯 I choose: **${pick}**`);
  },
};
