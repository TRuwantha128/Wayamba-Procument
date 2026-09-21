#!/usr/bin/env bash
# Shared helpers for the procurement backup scripts.
set -Eeuo pipefail
umask 077

BACKUP_CONFIG="${BACKUP_CONFIG:-/etc/procurement-backup/backup.env}"
if [[ ! -r "$BACKUP_CONFIG" ]]; then
  echo "Config not found: $BACKUP_CONFIG" >&2
  exit 2
fi
set -a
# shellcheck source=/dev/null
source "$BACKUP_CONFIG"
set +a

: "${DATABASE_URL:?DATABASE_URL is not set in $BACKUP_CONFIG}"
: "${BACKUP_ROOT:?BACKUP_ROOT is not set in $BACKUP_CONFIG}"

HOST_NAME="$(hostname -f 2>/dev/null || hostname)"
export PGOPTIONS="${PGOPTIONS:--c client_min_messages=warning}"
LOCK_DIR="${LOCK_DIR:-/run/lock}"
RUN_ID=""
RUN_KIND=""
ERR_LOG="$(mktemp /tmp/procurement-backup-err.XXXXXX)"
exec 2> >(tee -a "$ERR_LOG" >&2)

log() { printf '%s [%s] %s\n' "$(date '+%F %T')" "${RUN_KIND:-backup}" "$*"; }

human_size() { numfmt --to=iec --suffix=B "${1:-0}" 2>/dev/null || echo "${1:-0}B"; }

sql() {
  psql "$DATABASE_URL" -X -q -At -v ON_ERROR_STOP=1 "$@"
}

record_start() {
  RUN_KIND="$1"
  RUN_ID="$(sql -v kind="$RUN_KIND" -v host="$HOST_NAME" <<'SQL' || true
INSERT INTO backup_runs (kind, status, host) VALUES (:'kind', 'RUNNING', :'host') RETURNING id;
SQL
)"
  RUN_ID="${RUN_ID//[^0-9]/}"
  log "started (run ${RUN_ID:-not recorded})"
}

record_end() {
  local status="$1" size="${2:-}" location="${3:-}" details="${4:-}"
  if [[ -n "$RUN_ID" ]]; then
    sql -v id="$RUN_ID" -v status="$status" -v size="$size" -v location="$location" -v details="$details" <<'SQL' || true
UPDATE backup_runs
SET status = :'status',
    finished_at = NOW(),
    size_bytes = NULLIF(:'size', '')::bigint,
    location = NULLIF(:'location', ''),
    details = NULLIF(:'details', '')
WHERE id = :'id'::bigint;
SQL
  fi
  log "$status ${details}"
  RUN_ID=""
}

notify_failure() {
  local message="$1"
  if [[ -n "${ALERT_EMAIL:-}" ]] && command -v mail >/dev/null 2>&1; then
    printf '%s\n\nHost: %s\nTime: %s\n' "$message" "$HOST_NAME" "$(date)" \
      | mail -s "[Procurement backup] FAILED: ${RUN_KIND}" "$ALERT_EMAIL" || true
  fi
  if [[ -n "${HEALTHCHECK_URL:-}" ]]; then
    curl -fsS -m 10 --retry 3 --data-raw "$message" "${HEALTHCHECK_URL%/}/fail" >/dev/null 2>&1 || true
  fi
}

notify_success() {
  if [[ -n "${HEALTHCHECK_URL:-}" ]]; then
    curl -fsS -m 10 --retry 3 "$HEALTHCHECK_URL" >/dev/null 2>&1 || true
  fi
}

on_error() {
  local code=$? line="${1:-?}" cmd="${BASH_COMMAND:-}" reason
  sleep 0.3
  reason="$(grep -v '^\s*$' "$ERR_LOG" 2>/dev/null | tail -n 1 || true)"
  reason="${reason:-${cmd} (line ${line})}"
  local msg="${RUN_KIND:-backup} failed (exit ${code}): ${reason:0:200}"
  if [[ -n "$RUN_ID" ]]; then
    record_end FAILED "" "" "$msg"
  fi
  notify_failure "$msg"
  rm -f "$ERR_LOG"
  exit "$code"
}
trap 'on_error $LINENO' ERR
trap 'rm -f "$ERR_LOG"' EXIT

with_lock() {
  local name="$1"
  mkdir -p "$LOCK_DIR"
  exec 9>"$LOCK_DIR/procurement-backup-${name}.lock"
  if ! flock -n 9; then
    log "another ${name} run is in progress, skipping"
    exit 0
  fi
}

restic_local() {
  restic --repo "$RESTIC_LOCAL_REPO" --password-file "$RESTIC_PASSWORD_FILE" "$@"
}

restic_offsite() {
  restic --repo "$RESTIC_OFFSITE_REPO" --password-file "$RESTIC_PASSWORD_FILE" "$@"
}

ensure_restic_repo() {
  local repo="$1" out
  if out="$(restic --repo "$repo" --password-file "$RESTIC_PASSWORD_FILE" cat config 2>&1 >/dev/null)"; then
    return 0
  fi
  if grep -qi "wrong password\|no key found" <<<"$out"; then
    echo "restic password does not match repository $repo" >&2
    return 1
  fi
  log "initialising restic repository $repo"
  restic --repo "$repo" --password-file "$RESTIC_PASSWORD_FILE" init >/dev/null
}

latest_dump() {
  find "$BACKUP_ROOT/db" -maxdepth 1 -name '*.dump' -printf '%T@ %p\n' 2>/dev/null \
    | sort -rn | head -n 1 | cut -d' ' -f2-
}
