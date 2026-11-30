const { SlashCommandBuilder, MessageFlags } = require('discord.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('help')
    .setDescription('List available commands'),

  async execute(interaction) {
    const lines = interaction.client.commands
      .map((command) => `**/${command.data.name}** — ${command.data.description}`)
      .sort();
    await interaction.reply({ content: lines.join('\n'), flags: MessageFlags.Ephemeral });
  },
};
