const { SlashCommandBuilder, PermissionFlagsBits, MessageFlags, InteractionContextType } = require('discord.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('ban')
    .setDescription('Ban a member from this server')
    .addUserOption((option) => option.setName('user').setDescription('Who to ban').setRequired(true))
    .addStringOption((option) => option.setName('reason').setDescription('Reason').setMaxLength(512))
    .addIntegerOption((option) =>
      option
        .setName('delete_message_days')
        .setDescription("Days of the user's messages to delete (0-7, default 0)")
        .setMinValue(0)
        .setMaxValue(7),
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
    .setContexts(InteractionContextType.Guild),

  async execute(interaction) {
    if (!interaction.memberPermissions.has(PermissionFlagsBits.BanMembers)) {
      await interaction.reply({ content: 'You need the Ban Members permission to use this.', flags: MessageFlags.Ephemeral });
      return;
    }
    if (!interaction.guild.members.me.permissions.has(PermissionFlagsBits.BanMembers)) {
      await interaction.reply({ content: "I don't have permission to ban members here.", flags: MessageFlags.Ephemeral });
      return;
    }

    const targetUser = interaction.options.getUser('user', true);
    const reason = interaction.options.getString('reason') ?? 'No reason provided';
    const deleteMessageDays = interaction.options.getInteger('delete_message_days') ?? 0;

    const targetMember = await interaction.guild.members.fetch(targetUser.id).catch(() => null);
    if (
      targetMember &&
      interaction.user.id !== interaction.guild.ownerId &&
      interaction.member.roles.highest.comparePositionTo(targetMember.roles.highest) <= 0
    ) {
      await interaction.reply({ content: "You can't ban someone with an equal or higher role.", flags: MessageFlags.Ephemeral });
      return;
    }
    if (targetMember && !targetMember.bannable) {
      await interaction.reply({ content: "I can't ban that member (role hierarchy or server owner).", flags: MessageFlags.Ephemeral });
      return;
    }

    try {
      await interaction.guild.members.ban(targetUser, {
        reason,
        deleteMessageSeconds: deleteMessageDays * 86400,
      });
    } catch (err) {
      // Discord itself still enforces role hierarchy even when targetMember
      // was null above (a not-currently-a-member ban-by-ID) -- this is what
      // turns that rejection into a readable reply instead of a raw error.
      console.error('[ban] failed:', err);
      await interaction.reply({ content: `Could not ban that user: ${err.message || err}`, flags: MessageFlags.Ephemeral });
      return;
    }
    await interaction.reply(`🔨 Banned **${targetUser.tag}** — ${reason}`);
  },
};
