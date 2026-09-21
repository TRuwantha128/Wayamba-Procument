#!/usr/bin/env bash
# Nightly logical backup of the database (portable, restorable on any PostgreSQL).
# shellcheck source=lib.sh
source "$(dirname "$0")/lib.sh"
with_lock db-dump
record_start DB_DUMP

DUMP_DIR="$BACKUP_ROOT/db"
mkdir -p "$DUMP_DIR"
stamp="$(date +%Y%m%d-%H%M%S)"
tmp="$DUMP_DIR/.${DB_NAME:-db}-${stamp}.dump.partial"
final="$DUMP_DIR/${DB_NAME:-db}-${stamp}.dump"

pg_dump "$DATABASE_URL" --format=custom --compress=9 --no-owner --no-privileges --file="$tmp"

# A dump that cannot be listed cannot be restored - fail loudly.
tables="$(pg_restore --list "$tmp" | grep -c ' TABLE DATA ' || true)"
if [[ "${tables:-0}" -lt 1 ]]; then
  rm -f "$tmp"
  echo "dump contains no table data" >&2
  false
fi

mv "$tmp" "$final"
( cd "$DUMP_DIR" && sha256sum "$(basename "$final")" > "$(basename "$final").sha256" )

# Retention: delete dumps older than DUMP_KEEP_DAYS but always keep the newest DUMP_KEEP_MIN.
keep_min="${DUMP_KEEP_MIN:-7}"
mapfile -t all < <(find "$DUMP_DIR" -maxdepth 1 -name '*.dump' -printf '%T@ %p\n' | sort -rn | cut -d' ' -f2-)
for ((i = keep_min; i < ${#all[@]}; i++)); do
  f="${all[$i]}"
  if [[ -n "$(find "$f" -mtime +"${DUMP_KEEP_DAYS:-14}" -print)" ]]; then
    rm -f "$f" "$f.sha256"
    log "removed old dump $(basename "$f")"
  fi
done

size="$(stat -c %s "$final")"
record_end SUCCESS "$size" "$final" "${tables} tables, $(human_size "$size")"
notify_success
