const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const express = require('express');
const { checkForUpdate, applyUpdate } = require('./update');

function timingSafeEqual(a, b) {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
}

// Gates /api/update/*. Fails closed: if ADMIN_PASSWORD isn't set, these
// routes are unreachable rather than falling back to no-auth-required --
// see the comment above `volumes:` in docker-compose.yml for why this
// matters (the routes can trigger host-level Docker operations).
function requireAdmin(config) {
  return (req, res, next) => {
    if (!config.ADMIN_PASSWORD) {
      return res.status(503).json({ error: 'update feature not configured (ADMIN_PASSWORD unset)' });
    }
    const header = req.headers.authorization || '';
    const [scheme, encoded] = header.split(' ');
    if (scheme !== 'Basic' || !encoded) {
      res.set('WWW-Authenticate', 'Basic realm="rem1706bot admin"');
      return res.status(401).json({ error: 'authentication required' });
    }
    const [user, pass] = Buffer.from(encoded, 'base64').toString('utf8').split(':');
    if (!timingSafeEqual(user || '', config.ADMIN_USER) || !timingSafeEqual(pass || '', config.ADMIN_PASSWORD)) {
      res.set('WWW-Authenticate', 'Basic realm="rem1706bot admin"');
      return res.status(401).json({ error: 'invalid credentials' });
    }
    next();
  };
}

// state is a shared mutable object updated by index.js (e.g. lastCommand)
function createApp(client, state, config) {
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

  // Unauthenticated on purpose -- just tells the dashboard whether to show
  // the update UI at all. Reveals no secret; ADMIN_PASSWORD itself is never
  // sent back.
  app.get('/api/update/enabled', (req, res) => {
    res.json({ enabled: Boolean(config.ADMIN_PASSWORD) });
  });

  app.get('/api/update/check', requireAdmin(config), async (req, res) => {
    try {
      const result = await checkForUpdate();
      res.json(result);
    } catch (err) {
      console.error('[update] check failed:', err);
      res.status(500).json({ error: 'update check failed', detail: String(err.message || err) });
    }
  });

  app.post('/api/update/apply', requireAdmin(config), (req, res) => {
    try {
      applyUpdate();
      res.status(202).json({ status: 'update started' });
    } catch (err) {
      console.error('[update] apply failed to start:', err);
      res.status(500).json({ error: 'failed to start update', detail: String(err.message || err) });
    }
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
