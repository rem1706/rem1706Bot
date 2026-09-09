const fs = require('node:fs');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');

const execFileAsync = promisify(execFile);

const COMPOSE_FILE = process.env.UPDATE_COMPOSE_FILE || '/deploy/docker-compose.yml';
const IMAGE_REF = 'ghcr.io/rem1706/rem1706bot:latest';
const DOCKER_SOCKET = '/var/run/docker.sock';
// Written to request an update, read by scripts/update-watcher.sh running
// on the HOST (via cron) -- see the big comment on applyUpdate() below for
// why the actual pull+recreate can't happen inside this container anymore.
const TRIGGER_FILE = process.env.UPDATE_TRIGGER_FILE || '/data/.update-requested';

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
// "pull" are the same operation; we just diff the digest before/after. This
// is safe to run from inside the container: pulling image layers doesn't
// touch the running container, unlike `up -d` below.
async function checkForUpdate() {
  const before = await getLocalDigest();
  await execFileAsync('docker', ['compose', '-f', COMPOSE_FILE, 'pull'], { timeout: 120000 });
  const after = await getLocalDigest();
  return {
    updateAvailable: before !== null && after !== null && before !== after,
    currentDigest: after,
  };
}

// Does NOT run `docker compose up -d` itself. That used to be attempted
// from inside this very container (via the mounted socket), but it's a
// race that reliably corrupts the deployment: `up -d` replaces the running
// container by creating a new one, starting it, then killing the old one
// -- but the shell process doing that replacing was itself a process
// *inside* the container being killed, so it routinely got cut off between
// "new container created" and "new container started", leaving a
// half-created replacement and a force-killed original.
//
// Instead this just drops a trigger file under /data (writable, already
// bind-mounted). scripts/update-watcher.sh runs on the HOST via cron,
// notices the trigger, and performs the actual pull+recreate itself --
// where the process doing the replacing isn't the thing being replaced.
function applyUpdate() {
  fs.mkdirSync(path.dirname(TRIGGER_FILE), { recursive: true });
  fs.writeFileSync(TRIGGER_FILE, JSON.stringify({ requestedAt: new Date().toISOString() }));
}

module.exports = { isAvailable, checkForUpdate, applyUpdate };
