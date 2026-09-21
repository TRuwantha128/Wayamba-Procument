#!/usr/bin/env bash
# Prints the most recent backup runs.
# shellcheck source=lib.sh
source "$(dirname "$0")/lib.sh"
psql "$DATABASE_URL" -X -q -v ON_ERROR_STOP=1 <<'SQL'
SELECT kind,
       status,
       to_char(started_at, 'YYYY-MM-DD HH24:MI') AS started,
       COALESCE(to_char(finished_at - started_at, 'MI:SS'), '-') AS took,
       COALESCE(pg_size_pretty(size_bytes), '-') AS size,
       LEFT(COALESCE(details, ''), 70) AS details
FROM backup_runs
ORDER BY started_at DESC
LIMIT 25;
SQL
