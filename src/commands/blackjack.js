const {
  SlashCommandBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ComponentType,
  MessageFlags,
  InteractionContextType,
} = require('discord.js');
const economy = require('../economy');

const TIMEOUT_MS = 60_000; // no click for this long = automatic stand
const SUITS = ['♠', '♥', '♦', '♣'];
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

function newDeck() {
  const deck = SUITS.flatMap((suit) => RANKS.map((rank) => ({ rank, suit })));
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function handValue(hand) {
  let total = 0;
  let aces = 0;
  for (const { rank } of hand) {
    if (rank === 'A') {
      total += 11;
      aces += 1;
    } else if (['J', 'Q', 'K'].includes(rank)) {
      total += 10;
    } else {
      total += Number(rank);
    }
  }
  while (total > 21 && aces > 0) {
    total -= 10;
    aces -= 1;
  }
  return total;
}

const isBlackjack = (hand) => hand.length === 2 && handValue(hand) === 21;
const showHand = (hand) => hand.map((c) => `\`${c.rank}${c.suit}\``).join(' ');

// Dealer draws to 17 and stands on all 17s. Returns the payout (including
// the bet) and a result line.
function settle(deck, player, dealer, bet) {
  const p = handValue(player);
  if (p > 21) return { payout: 0, text: `💥 Bust! You lose ${economy.formatCoins(bet)}.` };

  while (handValue(dealer) < 17) dealer.push(deck.pop());
  const d = handValue(dealer);

  if (d > 21 || p > d) return { payout: bet * 2, text: `🎉 You win ${economy.formatCoins(bet)}!` };
  if (p === d) return { payout: bet, text: 'Push, you get your bet back.' };
  return { payout: 0, text: `Dealer wins. You lose ${economy.formatCoins(bet)}.` };
}

function render({ player, dealer, bet, hideHole, result, balance }) {
  const dealerLine = hideHole
    ? `${showHand(dealer.slice(0, 1))} \`??\``
    : `${showHand(dealer)} (${handValue(dealer)})`;
  const lines = [
    `🃏 **Blackjack**, bet ${economy.formatCoins(bet)}`,
    `Dealer: ${dealerLine}`,
    `You: ${showHand(player)} (${handValue(player)})`,
  ];
  if (result) lines.push('', result, `Balance: ${economy.formatCoins(balance)}`);
  return lines.join('\n');
}

const buttons = (disabled = false) =>
  new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('bj_hit').setLabel('Hit').setStyle(ButtonStyle.Primary).setDisabled(disabled),
    new ButtonBuilder().setCustomId('bj_stand').setLabel('Stand').setStyle(ButtonStyle.Secondary).setDisabled(disabled),
  );

module.exports = {
  handValue,
  settle,

  data: new SlashCommandBuilder()
    .setName('blackjack')
    .setDescription('Play a hand of blackjack against the dealer')
    .addIntegerOption((option) =>
      option.setName('bet').setDescription('Coins to bet').setRequired(true).setMinValue(economy.MIN_BET),
    )
    .setContexts(InteractionContextType.Guild),

  async execute(interaction) {
    const bet = interaction.options.getInteger('bet', true);
    if (!(await economy.placeBet(interaction, bet))) return;

    const { guildId } = interaction;
    const userId = interaction.user.id;
    const deck = newDeck();
    const player = [deck.pop(), deck.pop()];
    const dealer = [deck.pop(), deck.pop()];

    const finish = (payout, text) => {
      economy.recordGamble(guildId, userId, bet, payout);
      const balance = payout > 0 ? economy.add(guildId, userId, payout) : economy.getBalance(guildId, userId);
      return render({ player, dealer, bet, hideHole: false, result: text, balance });
    };

    // Naturals end the hand right away. A player blackjack pays 3:2.
    if (isBlackjack(player) || isBlackjack(dealer)) {
      let payout = 0;
      let text = `Dealer has blackjack. You lose ${economy.formatCoins(bet)}.`;
      if (isBlackjack(player) && isBlackjack(dealer)) {
        payout = bet;
        text = 'Both blackjack, push.';
      } else if (isBlackjack(player)) {
        payout = bet + Math.floor(bet * 1.5);
        text = `🎉 Blackjack! You win ${economy.formatCoins(payout - bet)}!`;
      }
      await interaction.reply(finish(payout, text));
      return;
    }

    await interaction.reply({ content: render({ player, dealer, bet, hideHole: true }), components: [buttons()] });
    const message = await interaction.fetchReply();
    const collector = message.createMessageComponentCollector({
      componentType: ComponentType.Button,
      time: TIMEOUT_MS,
    });

    let done = false;
    const end = (reason) => {
      if (done) return null;
      done = true;
      collector.stop(reason);
      const { payout, text } = settle(deck, player, dealer, bet);
      return finish(payout, text);
    };

    collector.on('collect', async (click) => {
      if (click.user.id !== userId) {
        await click.reply({ content: 'This isn\'t your game. Start your own with `/blackjack`.', flags: MessageFlags.Ephemeral });
        return;
      }
      if (click.customId === 'bj_hit') {
        player.push(deck.pop());
        // Bust or 21 ends your turn automatically.
        if (handValue(player) < 21) {
          collector.resetTimer();
          await click.update({ content: render({ player, dealer, bet, hideHole: true }), components: [buttons()] });
          return;
        }
      }
      const content = end('finished');
      if (content) await click.update({ content, components: [buttons(true)] });
    });

    collector.on('end', async () => {
      const content = end('time');
      if (content) {
        await interaction.editReply({ content: `${content}\n_(timed out, stood automatically)_`, components: [buttons(true)] });
      }
    });
  },
};
