#!/usr/bin/env bash
# Nightly job: database dump, then encrypted file backup and offsite copy.
set -Eeuo pipefail
dir="$(dirname "$0")"
"$dir/db-dump.sh"
"$dir/files-backup.sh"
