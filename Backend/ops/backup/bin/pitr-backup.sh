#!/usr/bin/env bash
# pgBackRest base backup for point-in-time recovery.  Usage: pitr-backup.sh full|diff|incr
# shellcheck source=lib.sh
source "$(dirname "$0")/lib.sh"
type="${1:-diff}"
case "$type" in full|diff|incr) ;; *) echo "usage: $0 full|diff|incr" >&2; exit 2 ;; esac

if [[ "${ENABLE_PITR:-false}" != "true" ]]; then
  log "ENABLE_PITR is not true - skipping"
  exit 0
fi

with_lock pitr
kind="PITR_FULL"
if [[ "$type" != "full" ]]; then kind="PITR_${type^^}"; fi
record_start "$kind"

stanza="${PGBACKREST_STANZA:-procurement}"
run_pgbr() {
  if [[ "$(id -un)" == "postgres" ]]; then pgbackrest "$@"; else runuser -u postgres -- pgbackrest "$@"; fi
}

run_pgbr --stanza="$stanza" check
run_pgbr --stanza="$stanza" --type="$type" backup

info="$(run_pgbr --stanza="$stanza" --output=json info)"
label="$(grep -o '"label":"[^"]*"' <<<"$info" | tail -n 1 | cut -d'"' -f4 || true)"
repo_path="$(run_pgbr --stanza="$stanza" --output=json info | grep -o '"path":"[^"]*"' | head -n1 | cut -d'"' -f4 || true)"
size=""
if [[ -n "$repo_path" && -d "$repo_path" ]]; then size="$(du -sb "$repo_path" | cut -f1)"; fi
record_end SUCCESS "$size" "pgbackrest:${stanza}" "${type} backup ${label}"
notify_success
