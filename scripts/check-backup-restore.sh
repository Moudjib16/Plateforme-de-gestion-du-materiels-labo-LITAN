#!/bin/sh
# TECH-04 : vérifie qu'une sauvegarde se restaure réellement dans une base jetable.
set -eu

script_dir="$(CDPATH= cd "$(dirname "$0")" && pwd)"
workdir="$(mktemp -d "${TMPDIR:-/tmp}/litan-backup-check.XXXXXX")"
target="litan_restore_check_$$"

PGHOST="${PGHOST:-localhost}"
PGPORT="${PGPORT:-5432}"
PGUSER="${PGUSER:-${POSTGRES_USER:-litan}}"
PGPASSWORD="${PGPASSWORD:-${POSTGRES_PASSWORD:-litan}}"
PGDATABASE="${PGDATABASE:-${POSTGRES_DB:-litan}}"
export PGHOST PGPORT PGUSER PGPASSWORD PGDATABASE

cleanup() {
  dropdb --if-exists "$target" >/dev/null 2>&1 || true
  rm -rf "$workdir"
}
trap cleanup EXIT INT TERM

BACKUP_DIR="$workdir" sh "$script_dir/backup-db.sh"
dump="$(find "$workdir" -maxdepth 1 -type f -name 'litan-*.dump' | head -n 1)"
if [ -z "$dump" ]; then
  echo "Aucune sauvegarde produite." >&2
  exit 1
fi

if ALLOW_OVERWRITE=0 sh "$script_dir/restore-db.sh" "$dump" "$PGDATABASE" >/dev/null 2>&1; then
  echo "Le garde-fou d'écrasement de la base source n'a pas fonctionné." >&2
  exit 1
fi

sh "$script_dir/restore-db.sh" "$dump" "$target"

tables="$(psql --dbname="$target" --tuples-only --no-align \
  --command="SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public' AND table_name IN ('Equipment', 'User', 'AuditLog', 'Loan')")"
if [ "$tables" != "4" ]; then
  echo "Tables attendues absentes après restauration (trouvé : $tables)." >&2
  exit 1
fi

source_count="$(psql --dbname="$PGDATABASE" --tuples-only --no-align \
  --command='SELECT count(*) FROM "Equipment"')"
restored_count="$(psql --dbname="$target" --tuples-only --no-align \
  --command='SELECT count(*) FROM "Equipment"')"
if [ "$source_count" != "$restored_count" ]; then
  echo "Nombre de matériels différent : source=$source_count, restauré=$restored_count" >&2
  exit 1
fi

echo "OK : sauvegarde et restauration vérifiées ($restored_count matériels)."
