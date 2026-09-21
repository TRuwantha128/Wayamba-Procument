#!/usr/bin/env bash
# Encrypted, versioned backup of uploaded documents, the app .env and the latest
# database dump; then copies the snapshot offsite.
# shellcheck source=lib.sh
source "$(dirname "$0")/lib.sh"
with_lock files
: "${RESTIC_PASSWORD_FILE:?}" "${RESTIC_LOCAL_REPO:?}"

record_start FILES
ensure_restic_repo "$RESTIC_LOCAL_REPO"

paths=()
if [[ -d "${UPLOADS_DIR:-}" ]]; then paths+=("$UPLOADS_DIR"); fi
if [[ -f "${APP_ENV_FILE:-}" ]]; then paths+=("$APP_ENV_FILE"); fi
if [[ -f "$BACKUP_CONFIG" ]]; then paths+=("$BACKUP_CONFIG"); fi
dump="$(latest_dump || true)"
if [[ -n "$dump" ]]; then paths+=("$dump" "$dump.sha256"); fi
if [[ ${#paths[@]} -eq 0 ]]; then
  echo "nothing to back up - check UPLOADS_DIR and APP_ENV_FILE" >&2
  false
fi

summary="$(restic_local backup --host "$HOST_NAME" --tag procurement --json "${paths[@]}" | tail -n 1)"
snapshot="$(sed -n 's/.*"snapshot_id":"\([0-9a-f]*\)".*/\1/p' <<<"$summary" | cut -c1-8)"
added="$(sed -n 's/.*"data_added":\([0-9]*\).*/\1/p' <<<"$summary")"
files="$(sed -n 's/.*"total_files_processed":\([0-9]*\).*/\1/p' <<<"$summary")"

keep=(--keep-daily "${RESTIC_KEEP_DAILY:-14}" --keep-weekly "${RESTIC_KEEP_WEEKLY:-8}"
      --keep-monthly "${RESTIC_KEEP_MONTHLY:-24}" --keep-yearly "${RESTIC_KEEP_YEARLY:-7}")

restic_local forget --host "$HOST_NAME" --tag procurement "${keep[@]}" --prune >/dev/null
restic_local check >/dev/null

repo_size="$(du -sb "$RESTIC_LOCAL_REPO" 2>/dev/null | cut -f1 || true)"
record_end SUCCESS "$repo_size" "$RESTIC_LOCAL_REPO" "snapshot ${snapshot:-?}, ${files:-?} files, $(human_size "${added:-0}") new"

# ── Offsite copy ──────────────────────────────────────────────────────────
if [[ -n "${RESTIC_OFFSITE_REPO:-}" ]]; then
  record_start OFFSITE
  if ! restic_offsite cat config >/dev/null 2>&1; then
    log "initialising offsite repository"
    restic_offsite init --copy-chunker-params \
      --from-repo "$RESTIC_LOCAL_REPO" --from-password-file "$RESTIC_PASSWORD_FILE" >/dev/null
  fi
  restic_offsite copy --from-repo "$RESTIC_LOCAL_REPO" --from-password-file "$RESTIC_PASSWORD_FILE" \
    --host "$HOST_NAME" --tag procurement >/dev/null
  if [[ "${OFFSITE_PRUNE:-true}" == "true" ]]; then
    restic_offsite forget --host "$HOST_NAME" --tag procurement "${keep[@]}" --prune >/dev/null
  fi
  count="$(restic_offsite snapshots --host "$HOST_NAME" --tag procurement --json | grep -o '"short_id"' | wc -l)"
  record_end SUCCESS "" "$RESTIC_OFFSITE_REPO" "${count} snapshots offsite"
else
  log "RESTIC_OFFSITE_REPO is empty - offsite copy skipped"
fi

notify_success
