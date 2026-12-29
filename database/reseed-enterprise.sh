#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
PG_USER="${POSTGRES_USER:-user}"

cd "$PROJECT_DIR"

for db in hr_db admissions_db notify_db; do
  docker compose exec -T postgres-database psql -U "$PG_USER" -d identity_db -tAc "SELECT 1 FROM pg_database WHERE datname='$db'" | grep -q 1 || \
    docker compose exec -T postgres-database psql -U "$PG_USER" -d identity_db -c "CREATE DATABASE $db;"
done

docker compose exec -T postgres-database psql -v ON_ERROR_STOP=1 -U "$PG_USER" -d identity_db < "$SCRIPT_DIR/seed.sql"
docker compose exec -T postgres-database psql -v ON_ERROR_STOP=1 -U "$PG_USER" -d identity_db < "$SCRIPT_DIR/seed-bulk.sql"
docker compose exec -T redis-event-cache redis-cli FLUSHALL || true

echo "Reseeded School OS Enterprise PostgreSQL databases (620+ students, 650+ grades, 650+ attendance logs, 640+ invoices — ~3,400+ rows total) and flushed Redis cache."
