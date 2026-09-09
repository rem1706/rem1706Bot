const fs = require('node:fs');
const { execFile, spawn } = require('node:child_process');
const { promisify } = require('node:util');

const execFileAsync = promisify(execFile);

const COMPOSE_FILE = process.env.UPDATE_COMPOSE_FILE || '/deploy/docker-compose.yml';
const IMAGE_REF = 'ghcr.io/rem1706/rem1706bot:latest';
const DOCKER_SOCKET = '/var/run/docker.sock';

// Requires the host's Docker socket + this file's directory + registry
// credentials to be bind-mounted into the container (see docker-compose.yml)
// -- runs `docker` as a CLI subprocess against the mounted socket rather
// than talking to the Engine API directly, so it reuses the exact same
// `docker compose pull`/`up -d` behavior already verified working over SSH.
// These mounts are optional (see docker-compose.yml's `volumes:` comment),
// so the dashboard needs a cheap way to know whether they're actually there
// before offering the feature at all.
function isAvailable() {
  return fs.existsSync(DOCKER_SOCKET) && fs.existsSync(COMPOSE_FILE);
}

async function getLocalDigest() {
  try {
    const { stdout } = await execFileAsync('docker', [
      'image',
      'inspect',
      IMAGE_REF,
      '--format',
      '{{index .RepoDigests 0}}',
    ]);
    return stdout.trim() || null;
  } catch {
    return null; // image not pulled locally yet, or docker/socket unavailable
  }
}

// Pulling is cheap when nothing changed -- Docker only exchanges manifests,
// no layer data, if the digest already matches what's local. So "check" and
// "pull" are the same operation; we just diff the digest before/after.
async function checkForUpdate() {
  const before = await getLocalDigest();
  await execFileAsync('docker', ['compose', '-f', COMPOSE_FILE, 'pull'], { timeout: 120000 });
  const after = await getLocalDigest();
  return {
    updateAvailable: before !== null && after !== null && before !== after,
    currentDigest: after,
  };
}

// Fires the actual recreate detached so it survives this Node process being
// killed partway through (the container running this code is itself what
// gets replaced). Caller must respond to the HTTP request before/without
// waiting on this to finish.
function applyUpdate() {
  const child = spawn(
    'sh',
    ['-c', `docker compose -f "${COMPOSE_FILE}" pull && docker compose -f "${COMPOSE_FILE}" up -d`],
    { detached: true, stdio: 'ignore' },
  );
  child.unref();
}

module.exports = { isAvailable, checkForUpdate, applyUpdate };
