const { SlashCommandBuilder, InteractionContextType } = require('discord.js');
const economy = require('../economy');

// weight = how often the symbol lands on a reel, triple = payout multiplier
// for three of a kind. Any two of a kind returns the bet. Expected return
// is ~95% of the bet, so the house slowly wins (see the README).
const SYMBOLS = [
  { emoji: '🍒', weight: 5, triple: 3 },
  { emoji: '🍋', weight: 4, triple: 5 },
  { emoji: '🍇', weight: 3, triple: 10 },
  { emoji: '🔔', weight: 2, triple: 30 },
  { emoji: '💎', weight: 1, triple: 200 },
];
const PAIR_MULTIPLIER = 1;
const TOTAL_WEIGHT = SYMBOLS.reduce((sum, s) => sum + s.weight, 0);

function spinReel() {
  let roll = Math.random() * TOTAL_WEIGHT;
  for (const symbol of SYMBOLS) {
    roll -= symbol.weight;
    if (roll < 0) return symbol;
  }
  return SYMBOLS[SYMBOLS.length - 1];
}

function multiplierFor(reels) {
  const [a, b, c] = reels;
  if (a === b && b === c) return a.triple;
  if (a === b || b === c || a === c) return PAIR_MULTIPLIER;
  return 0;
}

module.exports = {
  SYMBOLS,
  PAIR_MULTIPLIER,
  multiplierFor,

  data: new SlashCommandBuilder()
    .setName('slots')
    .setDescription('Spin the slot machine')
    .addIntegerOption((option) =>
      option.setName('bet').setDescription('Coins to bet').setRequired(true).setMinValue(economy.MIN_BET),
    )
    .setContexts(InteractionContextType.Guild),

  async execute(interaction) {
    const bet = interaction.options.getInteger('bet', true);
    if (!(await economy.placeBet(interaction, bet))) return;

    const reels = [spinReel(), spinReel(), spinReel()];
    const payout = Math.floor(bet * multiplierFor(reels));
    economy.recordGamble(interaction.guildId, interaction.user.id, bet, payout);
    const balance = payout > 0 ? economy.add(interaction.guildId, interaction.user.id, payout) : economy.getBalance(interaction.guildId, interaction.user.id);

    let result;
    if (payout > bet) result = `🎉 You win ${economy.formatCoins(payout - bet)}!`;
    else if (payout === bet) result = 'A pair, you get your bet back.';
    else result = `You lose ${economy.formatCoins(bet)}.`;

    await interaction.reply(
      `🎰 **[ ${reels.map((r) => r.emoji).join(' | ')} ]**\n${result}\nBalance: ${economy.formatCoins(balance)}`,
    );
  },
};
