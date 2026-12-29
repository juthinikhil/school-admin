#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
BACKUP_FILE="${1:-}"

if [ -z "$BACKUP_FILE" ]; then
  BACKUP_FILE=$(ls -1t "${SCRIPT_DIR}/backups"/*.sql.gz 2>/dev/null | head -n 1 || true)
fi

if [ -z "$BACKUP_FILE" ] || [ ! -f "$BACKUP_FILE" ]; then
  echo "Usage: $0 <path-to-backup.sql.gz>"
  echo "No backup file found under ${SCRIPT_DIR}/backups/"
  exit 1
fi

cd "$PROJECT_DIR"
echo "Restoring School OS Enterprise PostgreSQL databases from ${BACKUP_FILE}..."
gunzip -c "$BACKUP_FILE" | docker compose exec -T postgres-database psql -U "${POSTGRES_USER:-user}" -d postgres
docker compose exec -T redis-event-cache redis-cli FLUSHALL || true
echo "Restore complete and Redis cache flushed."
