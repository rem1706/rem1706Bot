const path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const DISCORD_TOKEN = process.env.DISCORD_TOKEN;
if (!DISCORD_TOKEN) {
  throw new Error('DISCORD_TOKEN is required (set it in bot/.env or the environment)');
}

module.exports = {
  DISCORD_TOKEN,
  CLIENT_ID: process.env.CLIENT_ID,
  GUILD_ID: process.env.GUILD_ID,
  API_PORT: Number(process.env.API_PORT) || 3001,
  API_HOST: process.env.API_HOST || '127.0.0.1',
  ADMIN_USER: process.env.ADMIN_USER || 'admin',
  ADMIN_PASSWORD: process.env.ADMIN_PASSWORD || '',
};
