#!/usr/bin/env bash
# Versioned SQL migrations for all 9 service databases.
# Layout: database/migrations/<db_name>/NNN_description.sql (applied in filename order).
# Tracking: schema_migrations table per database. Each file runs in a single transaction.
# Usage: ./database/migrate.sh [--stamp-baseline]
#   --stamp-baseline: mark 001_baseline as applied WITHOUT executing (for pre-existing databases).
set -euo pipefail
cd "$(dirname "$0")/.."

PGUSER="$(grep -E '^POSTGRES_USER=' .env 2>/dev/null | cut -d= -f2 || true)"
PGUSER="${PGUSER:-user}"
STAMP="${1:-}"

psql_exec() {
  docker compose exec -T postgres-database psql -U "$PGUSER" -v ON_ERROR_STOP=1 "$@"
}

DBS="identity_db academic_db attendance_db billing_db comms_db hr_db admissions_db notify_db ai_db hostel_db"

for db in $DBS; do
  dir="database/migrations/$db"
  [ -d "$dir" ] || { echo "== $db: no migrations dir, skipping"; continue; }
  psql_exec -d "$db" -q -c "CREATE TABLE IF NOT EXISTS schema_migrations (version TEXT PRIMARY KEY, applied_at TIMESTAMPTZ DEFAULT NOW())"
  for f in $(ls "$dir"/*.sql 2>/dev/null | sort); do
    version="$(basename "$f" .sql)"
    applied="$(psql_exec -d "$db" -tAc "SELECT 1 FROM schema_migrations WHERE version = '$version'")"
    if [ -n "$applied" ]; then
      continue
    fi
    if [ "$STAMP" = "--stamp-baseline" ] && [ "$version" = "001_baseline" ]; then
      psql_exec -d "$db" -q -c "INSERT INTO schema_migrations (version) VALUES ('$version')"
      echo "== $db: stamped $version (pre-existing schema)"
      continue
    fi
    echo "== $db: applying $version"
    psql_exec -d "$db" -q --single-transaction < "$f"
    psql_exec -d "$db" -q -c "INSERT INTO schema_migrations (version) VALUES ('$version')"
  done
done
echo "Migrations complete."