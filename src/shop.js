const crypto = require('node:crypto');
const economy = require('./economy');

const SHOP_SIZE = 6;
const WEIGHT = { common: 3, rare: 1 };
const PRANKS_PER_TARGET = 3;
const LUCK = { max: 5, prices: [1500, 1750, 2000, 2250, 2500], payPerLevel: 0.04, accidentPerLevel: 0.1, maxPayBonus: 0.6 };
const PICKPOCKET = { min: 25, max: 150, fine: 50 };
const SILLY_TITLE_MS = 24 * 60 * 60 * 1000;
const SILLY_TITLES = [
  'Professional Sock Sorter',
  'Senior Cloud Watcher',
  'Chief Banana Inspector',
  'Assistant to the Rubber Duck',
  'Certified Couch Tester',
];

const ITEMS = [
  { id: 'lucky', emoji: '🍀', name: 'Lucky Clover', price: 250, limit: 2, charges: 5, description: 'Next 5 shifts: +20% pay, accident chance halved' },
  { id: 'energy', emoji: '⚡', name: 'Energy Drink', price: 75, limit: 5, description: 'Skips one /job wait' },
  { id: 'hardhat', emoji: '⛑️', name: 'Hard Hat', price: 150, limit: 1, charges: 3, description: 'Next 3 accidents cost nothing' },
  { id: 'thermos', emoji: '☕', name: 'Coffee Thermos', price: 150, limit: 1, charges: 5, description: 'Next 5 waits are 15 min instead of 30' },
  { id: 'manual', emoji: '📘', name: 'Training Manual', price: 600, limit: 1, charges: 10, description: 'Double XP for 10 shifts' },
  { id: 'voucher', emoji: '🎁', name: 'Gift Voucher', price: 350, limit: 1, charges: 1, description: 'Next /daily pays double' },
  { id: 'bonuscheck', emoji: '💵', name: 'Bonus Check', price: 350, limit: 1, charges: 1, rare: true, description: 'Next accident-free shift pays triple' },
  { id: 'overtime', emoji: '🕒', name: 'Overtime Pass', price: 500, limit: 1, rare: true, description: '3 extra shifts, today only (one use per day)' },
  { id: 'golden', emoji: '🌟', name: 'Golden Clover', price: 500, limit: 1, charges: 5, rare: true, description: 'Next 5 shifts: +40% pay, no accidents' },
  { id: 'luck', emoji: '⭐', name: 'Luck Level', rare: true, permanent: true, description: 'Permanent: +4% pay, accident chance reduced by a tenth' },
  { id: 'banana', emoji: '🍌', name: 'Banana Peel', price: 150, limit: 2, charges: 1, prank: true, description: 'Prank: their next shift is a guaranteed accident' },
  { id: 'coldcoffee', emoji: '🧊', name: 'Cold Coffee', price: 100, limit: 2, charges: 1, prank: true, description: 'Prank: their next /job wait is 60 min' },
  { id: 'sillytitle', emoji: '🤡', name: 'Silly Title', price: 100, limit: 1, prank: true, description: 'Prank: silly job title for 24h' },
  { id: 'blackcat', emoji: '🐈‍⬛', name: 'Black Cat', price: 200, limit: 1, charges: 3, prank: true, description: 'Prank: double accident chance for 3 shifts' },
  { id: 'pickpocket', emoji: '🥷', name: 'Pickpocket Gloves', price: 150, limit: 1, rare: true, prank: true, description: 'Prank: 50% steal 25-150 coins, else pay them 50' },
  { id: 'bodyguard', emoji: '🛡️', name: 'Bodyguard', price: 200, limit: 1, charges: 1, description: 'Blocks the next prank against you' },
];

const byId = new Map(ITEMS.map((item) => [item.id, item]));
const label = (item) => `${item.emoji} ${item.name}`;
const randomInt = (min, max) => min + Math.floor(Math.random() * (max - min + 1));
const fail = (text) => ({ ok: false, text });
const done = (text) => ({ ok: true, text });

function dailyItems(guildId, now = Date.now()) {
  const day = economy.dayKey(now);
  const score = (item) => {
    const hash = crypto.createHash('sha256').update(`${guildId}:${day}:${item.id}`).digest();
    const roll = (hash.readUInt32BE(0) + 1) / (2 ** 32 + 1);
    return -Math.log(roll) / WEIGHT[item.rare ? 'rare' : 'common'];
  };
  return ITEMS.map((item) => ({ item, score: score(item) }))
    .sort((a, b) => a.score - b.score)
    .slice(0, SHOP_SIZE)
    .map(({ item }) => item);
}

function priceFor(guildId, userId, item) {
  return item.permanent ? LUCK.prices[economy.getStats(guildId, userId).luck] : item.price;
}

function buy(guildId, userId, itemId, now = Date.now()) {
  const item = byId.get(itemId);
  if (!dailyItems(guildId, now).includes(item)) return fail(`${label(item)} isn't in today's shop.`);
  const stats = economy.getStats(guildId, userId);
  const day = economy.dayKey(now);
  if (item.permanent && stats.luck >= LUCK.max) return fail('Your luck is already at the maximum level.');
  if (item.id === 'manual' && stats.jobLevel >= economy.MAX_JOB_LEVEL) return fail('You are already at the highest job level.');
  if (!item.permanent && economy.bought(guildId, userId, item.id, day) >= item.limit) {
    return fail(`You can only buy ${item.limit} ${label(item)} per day.`);
  }
  const price = priceFor(guildId, userId, item);
  return economy.transaction(() => {
    if (!economy.take(guildId, userId, price)) {
      return fail(`${label(item)} costs ${economy.formatCoins(price)}, you only have ${economy.formatCoins(stats.balance)}.`);
    }
    if (item.permanent) {
      economy.setLuck(guildId, userId, stats.luck + 1);
      return done(`${item.emoji} Your luck is now level ${stats.luck + 1} (-${economy.formatCoins(price)}).`);
    }
    economy.addItem(guildId, userId, item.id);
    economy.addPurchase(guildId, userId, item.id, day);
    return done(`🛒 You bought ${label(item)} for ${economy.formatCoins(price)}. Use it with \`/use\`.`);
  });
}

function useOnSelf(guildId, userId, item, now) {
  const active = (id) => economy.getEffect(guildId, userId, id, now);
  if (item.id === 'energy') {
    if (!economy.isWaiting(guildId, userId, now)) return fail('You are not waiting for a shift right now.');
    economy.skipWait(guildId, userId, now);
    return done(`${item.emoji} You're wide awake. Back to \`/job\`!`);
  }
  if (item.id === 'overtime') {
    const today = economy.dayKey(now);
    if (active('overtime')?.data === today) return fail('You already used an Overtime Pass today.');
    economy.setEffect(guildId, userId, 'overtime', { data: today });
    return done(`${item.emoji} You have 3 extra shifts today.`);
  }
  if (['lucky', 'golden'].includes(item.id) && (active('lucky') || active('golden'))) return fail('You already have an active clover.');
  if (active(item.id)) return fail(`${label(item)} is already active.`);
  if (item.id === 'manual' && economy.getStats(guildId, userId).jobLevel >= economy.MAX_JOB_LEVEL) {
    return fail('You are already at the highest job level.');
  }
  economy.setEffect(guildId, userId, item.id, { charges: item.charges });
  return done(`${label(item)} is now active. ${item.description}.`);
}

function usePrank(guildId, userId, item, targetId, now) {
  const day = economy.dayKey(now);
  if (economy.pranked(guildId, targetId, day) >= PRANKS_PER_TARGET) return fail('They have been pranked enough for today.');
  if (economy.getEffect(guildId, targetId, item.id, now)) return fail(`${label(item)} is already active on them.`);
  economy.addPrank(guildId, targetId, day);
  const intro = `${item.emoji} <@${userId}> used **${item.name}** on <@${targetId}>!`;
  if (economy.useCharge(guildId, targetId, 'bodyguard')) return done(`${intro}\n🛡️ Their Bodyguard blocked it.`);
  if (item.id === 'pickpocket') {
    const success = Math.random() < 0.5;
    const [from, to] = success ? [targetId, userId] : [userId, targetId];
    const amount = success ? randomInt(PICKPOCKET.min, PICKPOCKET.max) : PICKPOCKET.fine;
    const taken = economy.takeUpTo(guildId, from, amount);
    economy.add(guildId, to, taken);
    const outcome = success
      ? `They got away with ${economy.formatCoins(taken)}.`
      : `Caught! They paid ${economy.formatCoins(taken)} to their victim.`;
    return done(`${intro}\n${outcome}`);
  }
  if (item.id === 'sillytitle') {
    const title = SILLY_TITLES[Math.floor(Math.random() * SILLY_TITLES.length)];
    economy.setEffect(guildId, targetId, item.id, { expiresAt: now + SILLY_TITLE_MS, data: title });
    return done(`${intro}\nFor 24 hours they are a **${title}**.`);
  }
  economy.setEffect(guildId, targetId, item.id, { charges: item.charges });
  return done(`${intro}\n${item.description}.`);
}

function use(guildId, userId, itemId, target, now = Date.now()) {
  const item = byId.get(itemId);
  if (!economy.getItems(guildId, userId).some((row) => row.item === itemId)) return fail(`You don't own ${label(item)}.`);
  if (item.prank && !target) return fail('Pick a `user` to prank.');
  if (item.prank && (target.id === userId || target.bot)) return fail('You can\'t prank yourself or a bot.');
  if (!item.prank && target) return fail(`${label(item)} can only be used on yourself.`);
  return economy.transaction(() => {
    const result = item.prank ? usePrank(guildId, userId, item, target.id, now) : useOnSelf(guildId, userId, item, now);
    if (result.ok) economy.takeItem(guildId, userId, itemId);
    return result;
  });
}

function activeEffects(guildId, userId, now = Date.now()) {
  return ITEMS.flatMap((item) => {
    const effect = economy.getEffect(guildId, userId, item.id, now);
    if (!effect || (item.id === 'overtime' && effect.data !== economy.dayKey(now))) return [];
    let detail = '';
    if (effect.charges != null) detail = ` (${effect.charges} left)`;
    else if (item.id === 'sillytitle') detail = `: ${effect.data}, ends <t:${Math.floor(effect.expires_at / 1000)}:R>`;
    return [`${label(item)}${detail}`];
  });
}

module.exports = { ITEMS, LUCK, byId, label, dailyItems, priceFor, buy, use, activeEffects };
