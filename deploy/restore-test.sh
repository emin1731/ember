#!/usr/bin/env bash
# Restore test (spec §11): restores a backup into a scratch database next to the live one,
# compares row counts, then drops the scratch database. The live database is never touched.
#
#   deploy/restore-test.sh                       # newest dump in $BACKUP_DIR
#   deploy/restore-test.sh /path/to/file.dump    # a given dump (e.g. fetched with rclone copy)
set -euo pipefail

cd "$(dirname "$0")/.."
BACKUP_DIR="${BACKUP_DIR:-/opt/backups}"
SCRATCH=ember_restore_test
newest() { find "$BACKUP_DIR" -maxdepth 1 -name 'ember-*.dump' -printf '%T@ %p\n' 2>/dev/null | sort -n | tail -n 1 | cut -d' ' -f2-; }
FILE="${1:-$(newest)}"
[[ -f "$FILE" ]] || { echo "No backup found (looked for ${1:-$BACKUP_DIR/ember-*.dump})" >&2; exit 1; }

psql_in() { # database, SQL
  docker compose exec -T -e PGOPTIONS='-c client_min_messages=warning' db \
    sh -c "psql -U \"\$POSTGRES_USER\" -d $1 -v ON_ERROR_STOP=1 -qtAc \"$2\""
}
counts() { # database
  psql_in "$1" "SELECT 'users ' || (SELECT count(*) FROM users) || ', foods ' || (SELECT count(*) FROM foods) || ', recipe_ingredients ' || (SELECT count(*) FROM recipe_ingredients) || ', food_entries ' || (SELECT count(*) FROM food_entries) || ', goals ' || (SELECT count(*) FROM goals)"
}

echo "Restoring $FILE into the scratch database $SCRATCH"
psql_in postgres "DROP DATABASE IF EXISTS $SCRATCH"
psql_in postgres "CREATE DATABASE $SCRATCH"
trap 'psql_in postgres "DROP DATABASE IF EXISTS $SCRATCH" || true' EXIT
docker compose exec -T db sh -c "pg_restore -U \"\$POSTGRES_USER\" -d $SCRATCH --no-owner --exit-on-error" < "$FILE"

echo "Restored: $(counts "$SCRATCH")"
# shellcheck disable=SC2016 # $POSTGRES_DB expands inside the db container
echo "Live now: $(counts '"$POSTGRES_DB"')"
echo "Restore test passed on $(date -u +%F). Record this date in README.md (Backups)."
