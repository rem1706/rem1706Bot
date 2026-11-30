const { SlashCommandBuilder, MessageFlags, InteractionContextType } = require('discord.js');
const economy = require('../economy');

// European wheel: 0 (green) plus 1-36.
const RED = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);

function colorOf(n) {
  if (n === 0) return 'green';
  return RED.has(n) ? 'red' : 'black';
}

// Returns the payout multiplier (including the bet) for a bet on `on`
// (plus `number` for a straight bet) when the wheel lands on `n`.
function multiplierFor(on, number, n) {
  switch (on) {
    case 'red':
    case 'black':
      return colorOf(n) === on ? 2 : 0;
    case 'odd':
      return n !== 0 && n % 2 === 1 ? 2 : 0;
    case 'even':
      return n !== 0 && n % 2 === 0 ? 2 : 0;
    case 'low':
      return n >= 1 && n <= 18 ? 2 : 0;
    case 'high':
      return n >= 19 ? 2 : 0;
    case 'number':
      return n === number ? 36 : 0;
    default:
      return 0;
  }
}

const COLOR_EMOJI = { red: '🔴', black: '⚫', green: '🟢' };

module.exports = {
  multiplierFor,

  data: new SlashCommandBuilder()
    .setName('roulette')
    .setDescription('Bet on the roulette wheel')
    .addIntegerOption((option) =>
      option.setName('bet').setDescription('Coins to bet').setRequired(true).setMinValue(economy.MIN_BET),
    )
    .addStringOption((option) =>
      option
        .setName('on')
        .setDescription('What to bet on')
        .setRequired(true)
        .addChoices(
          { name: 'Red (2x)', value: 'red' },
          { name: 'Black (2x)', value: 'black' },
          { name: 'Odd (2x)', value: 'odd' },
          { name: 'Even (2x)', value: 'even' },
          { name: '1-18 (2x)', value: 'low' },
          { name: '19-36 (2x)', value: 'high' },
          { name: 'Single number (36x)', value: 'number' },
        ),
    )
    .addIntegerOption((option) =>
      option.setName('number').setDescription('Your number, for a single-number bet').setMinValue(0).setMaxValue(36),
    )
    .setContexts(InteractionContextType.Guild),

  async execute(interaction) {
    const bet = interaction.options.getInteger('bet', true);
    const on = interaction.options.getString('on', true);
    const number = interaction.options.getInteger('number');

    if (on === 'number' && number === null) {
      await interaction.reply({ content: 'Pick a `number` (0-36) for a single-number bet.', flags: MessageFlags.Ephemeral });
      return;
    }
    if (!(await economy.placeBet(interaction, bet))) return;

    const n = Math.floor(Math.random() * 37);
    const payout = bet * multiplierFor(on, number, n);
    economy.recordGamble(interaction.guildId, interaction.user.id, bet, payout);
    const balance = payout > 0
      ? economy.add(interaction.guildId, interaction.user.id, payout)
      : economy.getBalance(interaction.guildId, interaction.user.id);

    const outcome = payout > 0 ? `You win ${economy.formatCoins(payout - bet)}!` : `You lose ${economy.formatCoins(bet)}.`;
    await interaction.reply(
      `🎡 The ball lands on ${COLOR_EMOJI[colorOf(n)]} **${n}**. ${outcome}\nBalance: ${economy.formatCoins(balance)}`,
    );
  },
};
