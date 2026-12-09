#!/usr/bin/env bash
set -euo pipefail

# Scout Base PostgreSQL Backup Script
# Usage: ./scripts/backup-db.sh [output_dir]
# Supports both local DATABASE_URL and docker-compose container (scout-base-db).

BACKUP_DIR="${1:-./backups}"
TIMESTAMP="$(date +%Y%m%d_%H%M%S)"
FILENAME="scout_base_${TIMESTAMP}.sql.gz"

mkdir -p "$BACKUP_DIR"

if docker ps --format '{{.Names}}' 2>/dev/null | grep -q '^scout-base-db$'; then
  echo "Running backup from the scout-base-db Docker container..."
  docker exec scout-base-db pg_dump -U "${POSTGRES_USER:-scoutbase}" -d "${POSTGRES_DB:-scout_base}" --clean --if-exists | gzip > "${BACKUP_DIR}/${FILENAME}"
else
  if [ -z "${DATABASE_URL:-}" ]; then
    echo "ERROR: DATABASE_URL is not set and the scout-base-db Docker container is not running." >&2
    exit 1
  fi
  echo "Running backup with pg_dump (DATABASE_URL)..."
  pg_dump "$DATABASE_URL" --clean --if-exists | gzip > "${BACKUP_DIR}/${FILENAME}"
fi

echo "Backup saved: ${BACKUP_DIR}/${FILENAME}"
