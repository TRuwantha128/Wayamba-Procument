#!/usr/bin/env bash
# Runs every minute (systemd timer). It is the only thing that starts backups:
#   1. "Run backup now" requests made in the admin panel
#   2. the daily backup, at the time the admin chose in the panel
#   3. the weekly restore test, on the day and time the admin chose
# If the server was off at the scheduled time, the job runs as soon as it is back.
# shellcheck source=lib.sh
source "$(dirname "$0")/lib.sh"
with_lock scheduler
bin="$(dirname "$0")"

# ── 1. Manual requests ────────────────────────────────────────────────────
request_id="$(sql <<'SQL'
UPDATE backup_requests
SET status = 'RUNNING', picked_at = NOW()
WHERE id = (
  SELECT id FROM backup_requests
  WHERE status = 'PENDING'
  ORDER BY requested_at
  LIMIT 1
  FOR UPDATE SKIP LOCKED
)
RETURNING id;
SQL
)"
request_id="${request_id//[^0-9]/}"

if [[ -n "$request_id" ]]; then
  log "running backup requested from admin panel (request ${request_id})"
  code=0
  output="$("$bin/full-backup.sh" 2>&1)" || code=$?
  echo "$output"
  if (( code == 0 )); then
    status=DONE; message="Backup completed"
  else
    status=FAILED; message="$(grep -v '^\s*$' <<<"$output" | tail -n 2 | tr '\n' ' ')"
  fi
  sql -v id="$request_id" -v status="$status" -v message="$message" <<'SQL'
UPDATE backup_requests
SET status = :'status', finished_at = NOW(), message = :'message'
WHERE id = :'id'::bigint;
SQL
fi

# ── 2 & 3. Schedule chosen in the admin panel ─────────────────────────────
state="$(sql <<'SQL' || true
SELECT daily_due::text || ' ' || test_due::text FROM backup_schedule_state;
SQL
)"
read -r daily_due test_due <<<"${state:-false false}"

if [[ "$daily_due" == "true" ]]; then
  log "scheduled daily backup is due"
  "$bin/full-backup.sh" || log "scheduled daily backup failed (see backup activity)"
fi

if [[ "$test_due" == "true" ]]; then
  log "scheduled restore test is due"
  "$bin/restore-test.sh" || log "scheduled restore test failed (see backup activity)"
fi
