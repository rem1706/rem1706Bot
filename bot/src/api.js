const path = require('node:path');
const fs = require('node:fs');
const express = require('express');

// state is a shared mutable object updated by index.js (e.g. lastCommand)
function createApp(client, state) {
  const app = express();

  app.get('/api/status', (req, res) => {
    const guilds = client.guilds.cache.map((guild) => ({
      id: guild.id,
      name: guild.name,
      memberCount: guild.memberCount,
    }));

    res.json({
      online: client.isReady(),
      uptimeSeconds: process.uptime(),
      latencyMs: client.ws.ping,
      guildCount: guilds.length,
      guilds,
      lastCommand: state.commandHistory[0] ?? null,
      commandHistory: state.commandHistory,
    });
  });

  // In production the same process serves the dashboard's built static
  // files (see Dockerfile). If that build output isn't present (local dev),
  // this is a no-op and the dashboard is served by `astro dev` instead.
  const dashboardDist = path.join(__dirname, '..', '..', 'dashboard', 'dist');
  if (fs.existsSync(dashboardDist)) {
    app.use(express.static(dashboardDist));
    app.get('*', (req, res) => {
      res.sendFile(path.join(dashboardDist, 'index.html'));
    });
  }

  return app;
}

module.exports = { createApp };
