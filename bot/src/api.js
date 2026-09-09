const path = require('node:path');
const fs = require('node:fs');
const express = require('express');
const auth = require('./auth');
const commandConfig = require('./commandConfig');
const { isAvailable, checkForUpdate, applyUpdate } = require('./update');

function timingSafeEqualStr(a, b) {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  return bufA.length === bufB.length && require('node:crypto').timingSafeEqual(bufA, bufB);
}

// Gates every /api/* route below except /api/auth/*. Fails closed in both
// directions: unconfigured -> 428 (client should show the setup form, not
// treat this as "no auth needed"); configured but no/bad credentials -> 401.
function requireAuth(config) {
  return (req, res, next) => {
    if (!auth.isConfigured()) {
      return res.status(428).json({ error: 'setup required' });
    }
    const header = req.headers.authorization || '';
    const [scheme, encoded] = header.split(' ');
    if (scheme !== 'Basic' || !encoded) {
      res.set('WWW-Authenticate', 'Basic realm="rem1706bot"');
      return res.status(401).json({ error: 'authentication required' });
    }
    const [user, pass] = Buffer.from(encoded, 'base64').toString('utf8').split(':');
    if (!timingSafeEqualStr(user || '', config.ADMIN_USER) || !auth.verifyPassword(pass || '')) {
      res.set('WWW-Authenticate', 'Basic realm="rem1706bot"');
      return res.status(401).json({ error: 'invalid credentials' });
    }
    next();
  };
}

// state is a shared mutable object updated by index.js (e.g. lastCommand)
function createApp(client, state, config) {
  const app = express();
  app.use(express.json());

  // Public: lets the dashboard's app shell decide whether to show the
  // first-boot setup form or the login form, before any credentials exist.
  app.get('/api/auth/status', (req, res) => {
    res.json({ configured: auth.isConfigured(), username: config.ADMIN_USER });
  });

  // Public, but only does anything useful once: auth.setPassword refuses to
  // overwrite an existing credential, so this can't be used to take over an
  // already-configured instance.
  app.post('/api/auth/setup', (req, res) => {
    const { password } = req.body || {};
    if (typeof password !== 'string' || password.length < 8) {
      return res.status(400).json({ error: 'password must be at least 8 characters' });
    }
    if (auth.isConfigured()) {
      return res.status(409).json({ error: 'already configured' });
    }
    try {
      auth.setPassword(password);
      res.status(201).json({ ok: true });
    } catch (err) {
      console.error('[auth] setup failed:', err);
      res.status(500).json({ error: 'setup failed' });
    }
  });

  const requireAuthMw = requireAuth(config);

  app.get('/api/status', requireAuthMw, (req, res) => {
    const guilds = client.guilds.cache.map((guild) => ({
      id: guild.id,
      name: guild.name,
      memberCount: guild.memberCount,
      iconUrl: guild.iconURL({ size: 128 }),
      ownerId: guild.ownerId,
      joinedAt: guild.members.me?.joinedAt?.toISOString() ?? null,
    }));

    res.json({
      online: client.isReady(),
      uptimeSeconds: process.uptime(),
      latencyMs: client.ws.ping,
      latencyHistory: state.latencyHistory,
      guildCount: guilds.length,
      guilds,
      lastCommand: state.commandHistory[0] ?? null,
      commandHistory: state.commandHistory,
    });
  });

  // Toggles are per-server -- ?guildId= selects which server's state to
  // read. Without one, every command reports enabled (matches
  // commandConfig.isEnabled's "no guild -> always enabled" DM behavior)
  // rather than mixing states from different servers into one list.
  app.get('/api/commands', requireAuthMw, (req, res) => {
    const guildId = typeof req.query.guildId === 'string' ? req.query.guildId : null;
    const descriptions = new Map([...client.commands.values()].map((c) => [c.data.name, c.data.description]));
    const states = commandConfig.listStates(descriptions.keys(), guildId);
    res.json(states.map((state) => ({ ...state, description: descriptions.get(state.name) ?? '' })));
  });

  app.post('/api/commands/:name/toggle', requireAuthMw, (req, res) => {
    const { name } = req.params;
    if (!client.commands.has(name)) {
      return res.status(404).json({ error: 'unknown command' });
    }
    const { enabled, guildId } = req.body || {};
    if (typeof enabled !== 'boolean') {
      return res.status(400).json({ error: 'enabled must be a boolean' });
    }
    if (typeof guildId !== 'string' || !client.guilds.cache.has(guildId)) {
      return res.status(400).json({ error: 'guildId must reference a server the bot is in' });
    }
    commandConfig.setEnabled(name, guildId, enabled);
    res.json({ name, guildId, enabled });
  });

  app.get('/api/update/enabled', requireAuthMw, (req, res) => {
    res.json({ enabled: isAvailable() });
  });

  app.get('/api/update/check', requireAuthMw, async (req, res) => {
    try {
      const result = await checkForUpdate();
      res.json(result);
    } catch (err) {
      console.error('[update] check failed:', err);
      res.status(500).json({ error: 'update check failed', detail: String(err.message || err) });
    }
  });

  app.post('/api/update/apply', requireAuthMw, (req, res) => {
    try {
      applyUpdate();
      res.status(202).json({ status: 'update started' });
    } catch (err) {
      console.error('[update] apply failed to start:', err);
      res.status(500).json({ error: 'failed to start update', detail: String(err.message || err) });
    }
  });

  // Deliberately public/unauthenticated: this is the static app shell (HTML/
  // JS/CSS), not data. It has to load before the browser can show the
  // login/setup form in the first place -- every route that returns actual
  // bot data or can trigger an action is gated above. See README -> Deployment
  // notes on this tradeoff.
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
