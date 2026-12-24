#!/bin/sh
# TECH-04 : restauration d'un dump custom dans une base cible.
# Refuse d'écraser la base source sans ALLOW_OVERWRITE=1.
set -eu

if [ "$#" -ne 2 ]; then
  echo "Usage : $0 <fichier-dump> <base-cible>" >&2
  exit 2
fi

dump="$1"
target="$2"

case "$target" in
  ''|*[!A-Za-z0-9_]*)
    echo "Nom de base cible invalide : $target" >&2
    exit 2
    ;;
esac

if [ ! -s "$dump" ]; then
  echo "Dump introuvable ou vide : $dump" >&2
  exit 1
fi

PGHOST="${PGHOST:-localhost}"
PGPORT="${PGPORT:-5432}"
PGUSER="${PGUSER:-${POSTGRES_USER:-litan}}"
PGPASSWORD="${PGPASSWORD:-${POSTGRES_PASSWORD:-litan}}"
PGDATABASE="${PGDATABASE:-${POSTGRES_DB:-litan}}"
export PGHOST PGPORT PGUSER PGPASSWORD PGDATABASE

if [ "$target" = "$PGDATABASE" ] && [ "${ALLOW_OVERWRITE:-0}" != "1" ]; then
  echo "Refus : la cible est la base source ($PGDATABASE). Utilisez ALLOW_OVERWRITE=1 pour un écrasement volontaire." >&2
  exit 1
fi

exists="$(psql --dbname=postgres --tuples-only --no-align \
  --command="SELECT 1 FROM pg_database WHERE datname = '$target'")"
if [ "$exists" != "1" ]; then
  createdb "$target"
fi

pg_restore --clean --if-exists --no-owner --no-privileges --single-transaction \
  --dbname="$target" "$dump"
echo "Base $target restaurée depuis $dump"
