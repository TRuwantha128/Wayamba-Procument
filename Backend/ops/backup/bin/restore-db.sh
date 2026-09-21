#!/usr/bin/env bash
# Restore the database from a nightly dump.
#
#   restore-db.sh --list
#   restore-db.sh [--dump FILE] [--target-db NAME]          restore into a NEW database (safe)
#   restore-db.sh [--dump FILE] --replace-live              swap the live database (asks to confirm)
#
# --replace-live never deletes the current database: it is renamed to
# <name>_before_restore_<timestamp> so the restore itself can be undone.
# shellcheck source=lib.sh
source "$(dirname "$0")/lib.sh"
: "${ADMIN_DATABASE_URL:?ADMIN_DATABASE_URL is required}"

dump=""; target=""; replace=false
while [[ $# -gt 0 ]]; do
  case "$1" in
    --list) find "$BACKUP_ROOT/db" -maxdepth 1 -name '*.dump' -printf '%TY-%Tm-%Td %TH:%TM  %10s  %p\n' | sort -r; exit 0 ;;
    --dump) dump="$2"; shift 2 ;;
    --target-db) target="$2"; shift 2 ;;
    --replace-live) replace=true; shift ;;
    -h|--help) sed -n '2,11p' "$0"; exit 0 ;;
    *) echo "unknown option $1" >&2; exit 2 ;;
  esac
done

dump="${dump:-$(latest_dump)}"
if [[ ! -f "$dump" ]]; then echo "dump not found: ${dump:-none}" >&2; exit 1; fi
if [[ -f "$dump.sha256" ]]; then ( cd "$(dirname "$dump")" && sha256sum --quiet -c "$(basename "$dump").sha256" ); fi

live="${DB_NAME:?DB_NAME is required}"
stamp="$(date +%Y%m%d_%H%M%S)"
admin() { psql "$ADMIN_DATABASE_URL" -X -q -v ON_ERROR_STOP=1 "$@"; }
owner_opts=(); create_owner=""
if [[ -n "${APP_DB_OWNER:-}" ]]; then
  owner_opts=(--role="$APP_DB_OWNER")
  create_owner=" OWNER \"${APP_DB_OWNER}\""
fi
restore_into() {
  admin -c "CREATE DATABASE \"$1\"${create_owner}"
  pg_restore --no-owner --no-privileges --exit-on-error "${owner_opts[@]}" --dbname="$(url_for "$1")" "$dump"
}
url_for() { sed -E "s#^(postgres(ql)?://[^/]+)/[^?]*#\1/$1#" <<<"$ADMIN_DATABASE_URL"; }

db_exists() {
  [[ "$(admin -At -v name="$1" <<<"SELECT 1 FROM pg_database WHERE datname = :'name';")" == "1" ]]
}

if ! $replace; then
  target="${target:-${live}_restored_${stamp}}"
  if db_exists "$target"; then
    if [[ "$target" == "$live" ]]; then
      echo "database ${live} already exists - use --replace-live to restore over it" >&2
    else
      echo "database ${target} already exists - choose another --target-db" >&2
    fi
    exit 2
  fi
  log "restoring $(basename "$dump") into new database ${target}"
  restore_into "$target"
  log "done. Inspect it with: psql \"$(url_for "$target" | sed -E 's#://[^@]*@#://***@#')\""
  exit 0
fi

echo "This will REPLACE the live database '${live}' with $(basename "$dump")."
echo "The current database will be kept as '${live}_before_restore_${stamp}'."
echo "Stop the application first:  systemctl stop procurement-api"
read -r -p "Type the database name (${live}) to continue: " answer
if [[ "$answer" != "$live" ]]; then echo "cancelled"; exit 1; fi

staging="${live}_incoming_${stamp}"
log "restoring into staging database ${staging}"
restore_into "$staging"

log "swapping databases"
if db_exists "$live"; then
  admin -v live="$live" <<'SQL' >/dev/null
SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = :'live' AND pid <> pg_backend_pid();
SQL
  admin -c "ALTER DATABASE \"${live}\" RENAME TO \"${live}_before_restore_${stamp}\""
fi
admin -c "ALTER DATABASE \"${staging}\" RENAME TO \"${live}\""
log "restore complete. Start the application:  systemctl start procurement-api"
log "previous data kept in ${live}_before_restore_${stamp} (drop it once everything is confirmed)"
