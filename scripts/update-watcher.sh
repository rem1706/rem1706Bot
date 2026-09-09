#!/usr/bin/env bash
# rem1706bot self-update watcher -- runs on the HOST (never inside a
# container), triggered periodically by cron. It watches for a trigger
# file that the dashboard's "Apply update" button writes (bot/src/update.js)
# and, when present, performs the actual `docker compose pull && up -d`
# here on the host.
#
# Why this exists instead of the container just running `docker compose up
# -d` on itself: that command replaces the running container (create new,
# start new, kill old), but the process issuing it was itself a process
# *inside* the container being killed -- Docker's own replace sequence
# would cut it off mid-flight, leaving a half-created new container and a
# force-killed old one. Doing the replace from a process that lives outside
# the container being replaced removes that race entirely.
#
# Setup (one-time): copy this script next to docker-compose.yml on the
# host (the same directory `docker compose` is run from -- see README ->
# Deployment -> Method B), make it executable, and add a cron entry:
#
#   chmod +x update-watcher.sh
#   crontab -e
#   # add this line (runs the check every minute; it's a no-op when
#   # there's no pending update, so this is cheap):
#   * * * * * /path/to/update-watcher.sh
set -uo pipefail

# cron runs with a minimal PATH -- make sure `docker` (and its `compose`
# plugin) is findable regardless of where it's installed on this host.
export PATH="/usr/local/bin:/usr/bin:/bin:$PATH"

DEPLOY_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TRIGGER_FILE="$DEPLOY_DIR/data/.update-requested"
LOCK_FILE="$DEPLOY_DIR/.update-watcher.lock"
LOG_FILE="$DEPLOY_DIR/update-watcher.log"

log() { printf '%s %s\n' "$(date -Iseconds)" "$1" >>"$LOG_FILE"; }

# Prevents two overlapping runs if a pull/recreate is still in progress
# when cron fires again.
exec 9>"$LOCK_FILE"
flock -n 9 || exit 0

[ -f "$TRIGGER_FILE" ] || exit 0

log "update requested -- starting pull + recreate"

# The trigger file (and the `data/` dir it lives in) is written by the bot
# container, which runs as root -- so `data/` may be root-owned on the
# host even though this script runs as an unprivileged user. Do the actual
# update FIRST and only try to clean up the trigger file after: if data/
# isn't writable by this user, the update still applies, it just logs a
# cleanup warning instead of silently skipping the update entirely (see
# README -> Self-update for the one-time `chown`/`chmod` fix for that).
cd "$DEPLOY_DIR"
if docker compose pull >>"$LOG_FILE" 2>&1 && docker compose up -d >>"$LOG_FILE" 2>&1; then
  log "update applied successfully"
else
  log "update FAILED -- see log output above"
fi

if ! rm -f "$TRIGGER_FILE" 2>>"$LOG_FILE"; then
  log "warning: could not remove trigger file (permissions?) -- next cron tick will re-run the update"
fi
