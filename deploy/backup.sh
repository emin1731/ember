#!/usr/bin/env bash
# Nightly database backup (spec §11). Cron: 0 3 * * * /opt/ember/deploy/backup.sh
#
# Writes a pg_dump (custom format) to $BACKUP_DIR, checks that it can be read back, keeps 14 days
# locally, and copies it to $BACKUP_REMOTE (an rclone crypt remote, so it is encrypted before it
# leaves the server), which also keeps 14 days. Finally it pings $BACKUP_PING_URL, if set, so a
# heartbeat monitor notices when backups stop.
set -euo pipefail
umask 077 # dumps contain personal data

cd "$(dirname "$0")/.."
BACKUP_DIR="${BACKUP_DIR:-/opt/backups}"
RETENTION_DAYS=14
# .env is not sourced: values such as MAIL_FROM=Ember <…> are not valid shell.
env_value() { grep -E "^$1=" .env | tail -n 1 | cut -d= -f2- || true; }
BACKUP_REMOTE="${BACKUP_REMOTE:-$(env_value BACKUP_REMOTE)}"
BACKUP_PING_URL="${BACKUP_PING_URL:-$(env_value BACKUP_PING_URL)}"

log() { echo "$(date -u +%FT%TZ) $*"; }

mkdir -p "$BACKUP_DIR"
FILE="$BACKUP_DIR/ember-$(date -u +%F-%H%M).dump"
trap 'rm -f "$FILE.partial"' EXIT

# The credentials come from the db container's own environment.
docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > "$FILE.partial"
# A dump that pg_restore cannot list is not a backup.
docker compose exec -T db pg_restore --list < "$FILE.partial" > /dev/null
mv "$FILE.partial" "$FILE"
log "backup written: $FILE ($(du -h "$FILE" | cut -f1))"

find "$BACKUP_DIR" -name 'ember-*.dump' -mtime +"$((RETENTION_DAYS - 1))" -delete
find "$BACKUP_DIR" -name 'ember-*.dump.partial' -delete

if [[ -n "$BACKUP_REMOTE" ]]; then
  rclone copy "$FILE" "$BACKUP_REMOTE"
  rclone delete --min-age "${RETENTION_DAYS}d" --include 'ember-*.dump' "$BACKUP_REMOTE"
  log "copied to $BACKUP_REMOTE"
else
  log "WARNING: BACKUP_REMOTE is not set; this backup exists only on this server" >&2
fi

if [[ -n "$BACKUP_PING_URL" ]]; then
  curl -fsS -m 10 --retry 3 -o /dev/null "$BACKUP_PING_URL" || log "WARNING: could not ping BACKUP_PING_URL" >&2
fi
