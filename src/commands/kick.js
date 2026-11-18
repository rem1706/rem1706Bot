const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('kick')
    .setDescription('Kick a member from this server')
    .addUserOption((option) => option.setName('user').setDescription('Who to kick').setRequired(true))
    .addStringOption((option) => option.setName('reason').setDescription('Reason'))
    // Hides the command from members without Kick Members by default. A
    // server admin can still change this later (integrations settings) --
    // the runtime check below is what actually enforces it.
    .setDefaultMemberPermissions(PermissionFlagsBits.KickMembers)
    .setDMPermission(false),

  async execute(interaction) {
    if (!interaction.memberPermissions.has(PermissionFlagsBits.KickMembers)) {
      await interaction.reply({ content: "You need the Kick Members permission to use this.", ephemeral: true });
      return;
    }
    if (!interaction.guild.members.me.permissions.has(PermissionFlagsBits.KickMembers)) {
      await interaction.reply({ content: "I don't have permission to kick members here.", ephemeral: true });
      return;
    }

    const target = interaction.options.getMember('user');
    const reason = interaction.options.getString('reason') ?? 'No reason provided';

    if (!target) {
      await interaction.reply({ content: 'That user is not a member of this server.', ephemeral: true });
      return;
    }
    if (!target.kickable) {
      await interaction.reply({ content: "I can't kick that member (role hierarchy or server owner).", ephemeral: true });
      return;
    }

    try {
      await target.kick(reason);
    } catch (err) {
      console.error('[kick] failed:', err);
      await interaction.reply({ content: `Could not kick that member: ${err.message || err}`, ephemeral: true });
      return;
    }
    await interaction.reply(`👢 Kicked **${target.user.tag}** — ${reason}`);
  },
};
