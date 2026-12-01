const { SlashCommandBuilder, time, TimestampStyles, MessageFlags, InteractionContextType } = require('discord.js');
const economy = require('../economy');
const shop = require('../shop');

const PAY = { min: 50, max: 250 }; // at level 1
const PAY_BONUS_PER_LEVEL = 0.1; // +10% pay per level above 1
const ACCIDENT_CHANCE = { level1: 0.15, perLevel: 0.01 }; // 15% at level 1, 6% at level 10
const TITLES = economy.JOB_TITLES;
const ACCIDENT_COST = { min: 25, max: 100 };

// {coins} gets filled in.
const JOBS = [
  'You flipped burgers for a whole shift and earned {coins}.',
  'You walked six very energetic dogs and earned {coins}.',
  'You fixed your neighbour\'s Wi-Fi (it was unplugged) and earned {coins}.',
  'You delivered pizzas in the rain and earned {coins}.',
  'You stocked shelves at the supermarket and earned {coins}.',
  'You washed cars all afternoon and earned {coins}.',
  'You babysat three kids and somehow survived. Earned {coins}.',
  'You mowed lawns in the whole street and earned {coins}.',
  'You streamed for five hours to two viewers. Donations: {coins}.',
  'You debugged someone\'s code (missing semicolon) and earned {coins}.',
];

const ACCIDENTS = [
  'You slipped on a wet floor at work. Hospital bill: {coins}.',
  'You dropped a whole tray of drinks. Your boss docked {coins} from your pay.',
  'A dog you were walking ran off. Vet bill and a new leash: {coins}.',
  'You crashed the delivery scooter. Repairs: {coins}.',
  'You got food poisoning from the staff lunch. Doctor visit: {coins}.',
  'You fell off a ladder stocking shelves. Ouch. {coins} gone.',
];

const randomInt = (min, max) => min + Math.floor(Math.random() * (max - min + 1));
const pick = (list) => list[Math.floor(Math.random() * list.length)];

module.exports = {
  data: new SlashCommandBuilder()
    .setName('job')
    .setDescription('Work a shift for coins (every 30 min, 10 per day). Careful, accidents happen.')
    .setContexts(InteractionContextType.Guild),

  async execute(interaction) {
    const { guildId } = interaction;
    const userId = interaction.user.id;

    const shift = economy.startJob(guildId, userId);
    if (!shift.ok && shift.reason === 'limit') {
      await interaction.reply({
        content: `🛌 You already worked ${shift.limit} shifts today. Come back after midnight.`,
        flags: MessageFlags.Ephemeral,
      });
      return;
    }
    if (!shift.ok) {
      const retry = time(Math.ceil(shift.retryAt / 1000), TimestampStyles.RelativeTime);
      await interaction.reply({ content: `😮‍💨 You're still tired from your last shift. Back to work ${retry}.`, flags: MessageFlags.Ephemeral });
      return;
    }
    const { level } = shift;
    const silly = economy.getEffect(guildId, userId, 'sillytitle');
    const title = `**Lvl ${level} ${silly?.data ?? TITLES[level - 1]}**`;
    let footer = `_${shift.jobsLeft}/${shift.limit} shifts left today`;
    if (level < economy.MAX_JOB_LEVEL) {
      footer += ` · ${shift.xp % economy.XP_PER_LEVEL}/${economy.XP_PER_LEVEL} XP to level ${level + 1}`;
    }
    footer += '_';
    if (shift.leveledUp) footer = `⬆️ **Promoted to ${TITLES[level - 1]}!** Better pay, fewer accidents.\n${footer}`;
    const left = footer;

    const { luck } = economy.getStats(guildId, userId);
    const golden = economy.useCharge(guildId, userId, 'golden');
    const lucky = economy.useCharge(guildId, userId, 'lucky');
    const cat = economy.useCharge(guildId, userId, 'blackcat');
    const banana = economy.useCharge(guildId, userId, 'banana');

    let chance = ACCIDENT_CHANCE.level1 - ACCIDENT_CHANCE.perLevel * (level - 1);
    chance *= 1 - shop.LUCK.accidentPerLevel * luck;
    if (lucky) chance *= 0.5;
    if (cat) chance *= 2;
    if (golden) chance = 0;

    if (banana || Math.random() < chance) {
      const covered = economy.useCharge(guildId, userId, 'hardhat');
      const lost = covered ? 0 : economy.takeUpTo(guildId, userId, randomInt(ACCIDENT_COST.min, ACCIDENT_COST.max));
      economy.recordAccident(guildId, userId, lost);
      const balance = economy.getBalance(guildId, userId);
      const text = pick(ACCIDENTS).replace('{coins}', `-${economy.formatCoins(lost)}`);
      const saved = covered ? '\n⛑️ Your Hard Hat covered the cost.' : '';
      await interaction.reply(`🚑 ${title}: ${text}${saved}\nBalance: ${economy.formatCoins(balance)}\n${left}`);
      return;
    }

    let clover = 0;
    if (golden) clover = 0.4;
    else if (lucky) clover = 0.2;
    const boost = Math.min(shop.LUCK.maxPayBonus, shop.LUCK.payPerLevel * luck + clover);
    const tripled = economy.useCharge(guildId, userId, 'bonuscheck');
    const base = randomInt(PAY.min, PAY.max) * (1 + PAY_BONUS_PER_LEVEL * (level - 1));
    const earned = Math.round(base * (1 + boost)) * (tripled ? 3 : 1);
    const balance = economy.add(guildId, userId, earned);
    const text = pick(JOBS).replace('{coins}', `+${economy.formatCoins(earned)}`);
    const bonus = tripled ? '\n💵 Bonus Check: triple pay!' : '';
    await interaction.reply(`💼 ${title}: ${text}${bonus}\nBalance: ${economy.formatCoins(balance)}\n${left}`);
  },
};
