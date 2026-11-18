const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('purge')
    .setDescription('Bulk-delete recent messages in this channel')
    .addIntegerOption((option) =>
      option
        .setName('amount')
        .setDescription('How many messages to delete (1-100)')
        .setMinValue(1)
        .setMaxValue(100)
        .setRequired(true),
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .setDMPermission(false),

  async execute(interaction) {
    if (!interaction.memberPermissions.has(PermissionFlagsBits.ManageMessages)) {
      await interaction.reply({ content: 'You need the Manage Messages permission to use this.', ephemeral: true });
      return;
    }
    if (!interaction.guild.members.me.permissions.has(PermissionFlagsBits.ManageMessages)) {
      await interaction.reply({ content: "I don't have permission to manage messages here.", ephemeral: true });
      return;
    }
    if (interaction.channel?.type !== ChannelType.GuildText) {
      await interaction.reply({ content: 'This can only be used in a regular text channel.', ephemeral: true });
      return;
    }

    const amount = interaction.options.getInteger('amount', true);
    await interaction.deferReply({ ephemeral: true });

    // bulkDelete's second arg (filterOld: true) silently skips messages
    // older than 14 days instead of throwing -- Discord's API can't bulk
    // delete those at all, so this is the friendliest option.
    try {
      const deleted = await interaction.channel.bulkDelete(amount, true);
      await interaction.editReply(
        `🧹 Deleted ${deleted.size} message(s)${deleted.size < amount ? ' (some were older than 14 days and were skipped)' : ''}.`,
      );
    } catch (err) {
      console.error('[purge] failed:', err);
      await interaction.editReply(`Could not delete messages: ${err.message || err}`);
    }
  },
};
