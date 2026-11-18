const path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const DISCORD_TOKEN = process.env.DISCORD_TOKEN;
if (!DISCORD_TOKEN) {
  throw new Error('DISCORD_TOKEN is required (set it in .env or the environment)');
}

module.exports = { DISCORD_TOKEN };
