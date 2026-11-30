const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('userinfo')
    .setDescription("Show a user's info")
    .addUserOption((option) =>
      option.setName('user').setDescription('Whose info to show (defaults to you)'),
    ),

  async execute(interaction) {
    const user = interaction.options.getUser('user') ?? interaction.user;
    // getMember() resolves from the interaction's own payload (Discord
    // includes it inline for USER-type options in guild interactions) --
    // no privileged gateway intent needed, unlike a gateway member-cache
    // lookup would require. Only meaningful in a guild -- this command can
    // also be run in a DM now that commands are global, where there's no
    // member to resolve.
    const member = !interaction.inGuild()
      ? null
      : interaction.options.getUser('user')
        ? interaction.options.getMember('user')
        : interaction.member;

    const embed = new EmbedBuilder()
      .setTitle(user.tag)
      .setThumbnail(user.displayAvatarURL({ size: 256 }))
      .addFields(
        { name: 'ID', value: user.id, inline: true },
        { name: 'Account created', value: `<t:${Math.floor(user.createdTimestamp / 1000)}:R>`, inline: true },
      );

    if (member) {
      embed.addFields(
        { name: 'Joined server', value: `<t:${Math.floor(member.joinedTimestamp / 1000)}:R>`, inline: true },
        {
          name: 'Top role',
          value: member.roles.highest.id === interaction.guild.id ? '@everyone' : `${member.roles.highest}`,
          inline: true,
        },
        { name: 'Roles', value: `${member.roles.cache.size - 1}`, inline: true },
      );
    }

    await interaction.reply({ embeds: [embed] });
  },
};
