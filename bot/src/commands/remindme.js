const { SlashCommandBuilder } = require('discord.js');
const { parseDuration, formatDuration } = require('../duration');

// setTimeout's delay is a 32-bit signed int internally -- anything longer
// overflows and fires almost immediately. Reminders also only live in
// process memory, so a bot restart (deploy, crash, self-update) silently
// drops any still pending -- keeping the cap short keeps that surprise small.
const MAX_DURATION_MS = 7 * 86_400_000; // 7 days

module.exports = {
  data: new SlashCommandBuilder()
    .setName('remindme')
    .setDescription('Get reminded by DM after a delay')
    .addStringOption((option) =>
      option
        .setName('duration')
        .setDescription('e.g. 10m, 2h, 1d (max 7d)')
        .setRequired(true),
    )
    .addStringOption((option) =>
      option.setName('message').setDescription('What to remind you about').setRequired(true),
    ),

  async execute(interaction) {
    const durationRaw = interaction.options.getString('duration', true);
    const message = interaction.options.getString('message', true);
    const ms = parseDuration(durationRaw);

    if (ms === null) {
      await interaction.reply({
        content: 'Could not parse that duration. Use a number plus s/m/h/d, e.g. `10m` or `2h`.',
        ephemeral: true,
      });
      return;
    }
    if (ms > MAX_DURATION_MS) {
      await interaction.reply({ content: 'Reminders can be at most 7 days out.', ephemeral: true });
      return;
    }

    await interaction.reply({ content: `⏰ Got it — I'll remind you in ${formatDuration(ms)}.`, ephemeral: true });

    setTimeout(async () => {
      try {
        await interaction.user.send(`⏰ Reminder: ${message}`);
      } catch (err) {
        console.error('[remindme] failed to DM reminder:', err);
      }
    }, ms);
  },
};
