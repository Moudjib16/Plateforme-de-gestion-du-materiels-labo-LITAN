#!/bin/sh
# TECH-04 : sauvegarde quotidienne de la base PostgreSQL (format custom pg_dump).
set -eu

PGHOST="${PGHOST:-localhost}"
PGPORT="${PGPORT:-5432}"
PGUSER="${PGUSER:-${POSTGRES_USER:-litan}}"
PGPASSWORD="${PGPASSWORD:-${POSTGRES_PASSWORD:-litan}}"
PGDATABASE="${PGDATABASE:-${POSTGRES_DB:-litan}}"
BACKUP_DIR="${BACKUP_DIR:-./backups}"
BACKUP_KEEP_DAYS="${BACKUP_KEEP_DAYS:-7}"
export PGHOST PGPORT PGUSER PGPASSWORD PGDATABASE

case "$BACKUP_KEEP_DAYS" in
  ''|*[!0-9]*)
    echo "BACKUP_KEEP_DAYS invalide : $BACKUP_KEEP_DAYS" >&2
    exit 1
    ;;
esac
if [ "$BACKUP_KEEP_DAYS" -lt 1 ]; then
  echo "BACKUP_KEEP_DAYS doit être supérieur ou égal à 1." >&2
  exit 1
fi

umask 077
mkdir -p "$BACKUP_DIR"

stamp="$(date -u +%Y%m%d-%H%M%S)"
target="$BACKUP_DIR/litan-$stamp.dump"
tmp="$target.tmp"
trap 'rm -f "$tmp"' EXIT INT TERM

pg_dump --format=custom --no-owner --no-privileges --file="$tmp"
if [ ! -s "$tmp" ]; then
  echo "Sauvegarde vide : $tmp" >&2
  exit 1
fi
mv "$tmp" "$target"
trap - EXIT INT TERM

find "$BACKUP_DIR" -maxdepth 1 -type f -name 'litan-*.dump' \
  -mtime +"$BACKUP_KEEP_DAYS" -exec rm -f {} \;

echo "Sauvegarde écrite : $target"
