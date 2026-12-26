#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
BACKUP_DIR="${SCRIPT_DIR}/backups"
USB_MOUNT="/mnt/usb_media_2"
USB_BACKUP_DIR="${USB_MOUNT}/backups/school-os-enterprise"

mkdir -p "$BACKUP_DIR"
STAMP=$(date +"%Y%m%d_%H%M%S")
OUT_FILE="${BACKUP_DIR}/school_os_enterprise_postgres_${STAMP}.sql.gz"

cd "$PROJECT_DIR"
echo "Backing up all School OS Enterprise PostgreSQL databases to ${OUT_FILE}..."
docker compose exec -T postgres-database pg_dumpall -U "${POSTGRES_USER:-user}" | gzip > "$OUT_FILE"
gzip -t "$OUT_FILE"

if [ "$(id -u)" -eq 0 ]; then
  chown "$(stat -c '%u:%g' "$BACKUP_DIR")" "$OUT_FILE"
fi

# Keep last 14 daily backups on local NVMe
ls -1t "${BACKUP_DIR}"/school_os_enterprise_postgres_*.sql.gz 2>/dev/null | tail -n +15 | xargs -r rm -f
echo "Backup complete: $(ls -lh "$OUT_FILE" | awk '{print $5, $9}')"

# Mirror backup to external USB drive when mounted (keep last 30)
if mountpoint -q "$USB_MOUNT"; then
  mkdir -p "$USB_BACKUP_DIR"
  cp -p "$OUT_FILE" "$USB_BACKUP_DIR/"
  ls -1t "${USB_BACKUP_DIR}"/school_os_enterprise_postgres_*.sql.gz 2>/dev/null | tail -n +31 | xargs -r rm -f
  echo "USB copy complete: ${USB_BACKUP_DIR}/$(basename "$OUT_FILE")"
else
  echo "WARNING: ${USB_MOUNT} is not mounted; skipping USB backup copy." >&2
fi
