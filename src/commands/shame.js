const { SlashCommandBuilder } = require('discord.js');
const economy = require('../economy');

// {user} and {coins} get filled in.
const LINES = [
  '🔔 Shame! Shame! Shame! {user} is down to {coins}.',
  '📉 Behold the poorest soul in the server: {user}, with a mighty {coins}.',
  '🪦 Here lies the wallet of {user}. {coins}. Gone but not forgotten.',
  '🍜 {user} is living on instant noodles with {coins} to their name.',
  '🎰 The casino thanks {user} for their generous donations. Remaining: {coins}.',
  '🧾 Financial advisors hate {user}. Balance: {coins}.',
];

module.exports = {
  data: new SlashCommandBuilder()
    .setName('shame')
    .setDescription('Publicly shame the member with the least coins in this server')
    .setDMPermission(false),

  async execute(interaction) {
    const poorest = economy.bottom(interaction.guildId);
    if (!poorest) {
      await interaction.reply('Nobody has a wallet yet, so nobody to shame. Try `/daily`.');
      return;
    }
    const line = LINES[Math.floor(Math.random() * LINES.length)]
      .replace('{user}', `<@${poorest.user_id}>`)
      .replace('{coins}', economy.formatCoins(poorest.balance));
    // Shows their name without pinging them.
    await interaction.reply({ content: line, allowedMentions: { parse: [] } });
  },
};
