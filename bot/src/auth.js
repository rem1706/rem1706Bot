const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

// /data must match docker-compose.yml's `./data:/data` mount exactly -- this
// is deliberately an absolute container path, not one derived from
// __dirname, because the deployed container's mount point (/data) has no
// fixed relationship to where the app source happens to live inside the
// image. Persisting outside the container's writable layer is what lets the
// admin password survive container recreation, including the self-update
// feature's own `docker compose up -d` (without this, every recreation
// would silently wipe the password). Override via ADMIN_CREDENTIALS_FILE for
// local dev, where there's no such mount.
const CREDENTIALS_FILE = process.env.ADMIN_CREDENTIALS_FILE || '/data/admin-credentials.json';

const SCRYPT_KEYLEN = 64;

function hashPassword(password, salt = crypto.randomBytes(16)) {
  const hash = crypto.scryptSync(password, salt, SCRYPT_KEYLEN);
  return { salt: salt.toString('hex'), hash: hash.toString('hex') };
}

function isConfigured() {
  return fs.existsSync(CREDENTIALS_FILE);
}

// Only succeeds once -- refuses to overwrite an existing credential. Callers
// (api.js) must not expose a "change password while already configured"
// path through this function; that's a deliberate, separate decision this
// module doesn't make.
function setPassword(password) {
  if (isConfigured()) {
    throw new Error('already configured');
  }
  const { salt, hash } = hashPassword(password);
  fs.mkdirSync(path.dirname(CREDENTIALS_FILE), { recursive: true });
  fs.writeFileSync(CREDENTIALS_FILE, JSON.stringify({ salt, hash }), { mode: 0o600 });
}

function verifyPassword(password) {
  if (!isConfigured()) return false;
  const { salt, hash } = JSON.parse(fs.readFileSync(CREDENTIALS_FILE, 'utf8'));
  const candidate = crypto.scryptSync(password, Buffer.from(salt, 'hex'), SCRYPT_KEYLEN);
  const stored = Buffer.from(hash, 'hex');
  return candidate.length === stored.length && crypto.timingSafeEqual(candidate, stored);
}

module.exports = { isConfigured, setPassword, verifyPassword };
