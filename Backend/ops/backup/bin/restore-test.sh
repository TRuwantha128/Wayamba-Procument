#!/usr/bin/env bash
# Proves the backups can actually be restored, without touching the live system.
# shellcheck source=lib.sh
source "$(dirname "$0")/lib.sh"
with_lock restore-test
: "${ADMIN_DATABASE_URL:?ADMIN_DATABASE_URL is required for the restore test}"
record_start RESTORE_TEST

scratch_db="procurement_restore_test"
work="$(mktemp -d /tmp/procurement-restore-test.XXXXXX)"
cleanup() {
  psql "$ADMIN_DATABASE_URL" -X -q -c "DROP DATABASE IF EXISTS ${scratch_db}" >/dev/null 2>&1 || true
  rm -rf "$work" "$ERR_LOG"
}
trap cleanup EXIT

db_url_for() {
  sed -E "s#^(postgres(ql)?://[^/]+)/[^?]*#\1/$1#" <<<"$ADMIN_DATABASE_URL"
}

notes=()

# 1. Database: restore the newest dump into a scratch database and compare.
dump="$(latest_dump || true)"
if [[ -z "$dump" ]]; then echo "no database dump found in $BACKUP_ROOT/db" >&2; false; fi
( cd "$(dirname "$dump")" && sha256sum --quiet -c "$(basename "$dump").sha256" )

psql "$ADMIN_DATABASE_URL" -X -q -v ON_ERROR_STOP=1 -c "DROP DATABASE IF EXISTS ${scratch_db}" >/dev/null
psql "$ADMIN_DATABASE_URL" -X -q -v ON_ERROR_STOP=1 -c "CREATE DATABASE ${scratch_db}" >/dev/null
scratch_url="$(db_url_for "$scratch_db")"
pg_restore --no-owner --no-privileges --exit-on-error --dbname="$scratch_url" "$dump"

for t in users purchase_requests request_items approvals; do
  live="$(sql -c "SELECT COUNT(*) FROM ${t}")"
  restored="$(psql "$scratch_url" -X -q -At -v ON_ERROR_STOP=1 -c "SELECT COUNT(*) FROM ${t}")"
  if (( live > 0 && restored == 0 )); then
    echo "table ${t}: restored copy is empty but live has ${live} rows" >&2
    false
  fi
  notes+=("${t} ${restored}/${live}")
done

# 2. Files: verify the repository and restore the latest snapshot to a temp folder.
if [[ -n "${RESTIC_LOCAL_REPO:-}" && -n "${RESTIC_PASSWORD_FILE:-}" ]]; then
  restic_local check --read-data-subset=10% >/dev/null
  restic_local restore latest --host "$HOST_NAME" --tag procurement --target "$work/files" >/dev/null
  restored_files="$(find "$work/files" -type f | wc -l)"
  if (( restored_files == 0 )); then echo "file snapshot restored no files" >&2; false; fi

  if [[ -d "${UPLOADS_DIR:-}" ]]; then
    sample="$(find "$UPLOADS_DIR" -type f -mmin +1440 2>/dev/null | shuf -n 1 || true)"
    if [[ -n "$sample" ]]; then
      copy="$work/files${sample}"
      if [[ ! -f "$copy" ]]; then echo "sample file missing from backup: $sample" >&2; false; fi
      if ! cmp -s "$sample" "$copy"; then echo "sample file differs from backup: $sample" >&2; false; fi
      notes+=("sample file verified")
    fi
  fi
  notes+=("${restored_files} files restored")
fi

# 3. Point-in-time repository integrity.
if [[ "${ENABLE_PITR:-false}" == "true" ]]; then
  if [[ "$(id -un)" == "postgres" ]]; then
    pgbackrest --stanza="${PGBACKREST_STANZA:-procurement}" verify >/dev/null
  else
    runuser -u postgres -- pgbackrest --stanza="${PGBACKREST_STANZA:-procurement}" verify >/dev/null
  fi
  notes+=("pgBackRest verified")
fi

summary="$(printf '%s, ' "${notes[@]}")"
record_end SUCCESS "" "$dump" "${summary%, }"
notify_success
