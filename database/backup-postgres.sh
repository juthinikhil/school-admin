#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
BACKUP_DIR="${SCRIPT_DIR}/backups"

mkdir -p "$BACKUP_DIR"
STAMP=$(date +"%Y%m%d_%H%M%S")
OUT_FILE="${BACKUP_DIR}/school_os_enterprise_postgres_${STAMP}.sql.gz"

cd "$PROJECT_DIR"
echo "Backing up all School OS Enterprise PostgreSQL databases to ${OUT_FILE}..."
docker compose exec -T postgres-database pg_dumpall -U "${POSTGRES_USER:-user}" | gzip > "$OUT_FILE"

# Keep last 14 backups
ls -1t "${BACKUP_DIR}"/school_os_enterprise_postgres_*.sql.gz 2>/dev/null | tail -n +15 | xargs -r rm -f
echo "Backup complete: $(ls -lh "$OUT_FILE" | awk '{print $5, $9}')"
