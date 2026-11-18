const os = require('node:os');
const { SlashCommandBuilder } = require('discord.js');

function formatUptime(seconds) {
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  return `${d}d ${h}h ${m}m ${s}s`;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('status')
    .setDescription('Show bot uptime, latency, and host info'),

  async execute(interaction) {
    const uptimeSeconds = process.uptime();
    const ping = interaction.client.ws.ping;
    const freeMemMb = Math.round(os.freemem() / 1024 / 1024);
    const totalMemMb = Math.round(os.totalmem() / 1024 / 1024);
    const loadAvg = os.loadavg().map((n) => n.toFixed(2)).join(', ');

    const lines = [
      `**Uptime:** ${formatUptime(uptimeSeconds)}`,
      `**Ping:** ${ping}ms`,
      `**CPUs:** ${os.cpus().length}`,
      `**Load avg (1/5/15m):** ${loadAvg}`,
      `**Memory:** ${totalMemMb - freeMemMb}MB / ${totalMemMb}MB used`,
      `**Platform:** ${os.platform()} (${os.arch()})`,
    ];

    await interaction.reply({ content: lines.join('\n') });
  },
};
