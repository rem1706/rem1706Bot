const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { parseDuration, formatDuration } = require('../duration');

const MAX_TIMEOUT_MS = 28 * 86_400_000; // Discord's own cap

module.exports = {
  data: new SlashCommandBuilder()
    .setName('timeout')
    .setDescription('Time out (mute) a member')
    .addUserOption((option) => option.setName('user').setDescription('Who to time out').setRequired(true))
    .addStringOption((option) =>
      option.setName('duration').setDescription('e.g. 10m, 2h, 1d (max 28d)').setRequired(true),
    )
    .addStringOption((option) => option.setName('reason').setDescription('Reason'))
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .setDMPermission(false),

  async execute(interaction) {
    if (!interaction.memberPermissions.has(PermissionFlagsBits.ModerateMembers)) {
      await interaction.reply({ content: 'You need the Timeout Members permission to use this.', ephemeral: true });
      return;
    }
    if (!interaction.guild.members.me.permissions.has(PermissionFlagsBits.ModerateMembers)) {
      await interaction.reply({ content: "I don't have permission to time out members here.", ephemeral: true });
      return;
    }

    const target = interaction.options.getMember('user');
    const durationRaw = interaction.options.getString('duration', true);
    const reason = interaction.options.getString('reason') ?? 'No reason provided';
    const ms = parseDuration(durationRaw);

    if (!target) {
      await interaction.reply({ content: 'That user is not a member of this server.', ephemeral: true });
      return;
    }
    if (ms === null) {
      await interaction.reply({
        content: 'Could not parse that duration. Use a number plus s/m/h/d, e.g. `10m` or `2h`.',
        ephemeral: true,
      });
      return;
    }
    if (ms > MAX_TIMEOUT_MS) {
      await interaction.reply({ content: 'Timeouts can be at most 28 days.', ephemeral: true });
      return;
    }
    if (!target.moderatable) {
      await interaction.reply({ content: "I can't time out that member (role hierarchy or server owner).", ephemeral: true });
      return;
    }

    try {
      await target.timeout(ms, reason);
    } catch (err) {
      console.error('[timeout] failed:', err);
      await interaction.reply({ content: `Could not time out that member: ${err.message || err}`, ephemeral: true });
      return;
    }
    await interaction.reply(`🔇 Timed out **${target.user.tag}** for ${formatDuration(ms)} — ${reason}`);
  },
};
