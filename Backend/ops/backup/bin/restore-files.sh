#!/usr/bin/env bash
# Restore uploaded documents / .env from the encrypted backups.
#
#   restore-files.sh --list [--offsite]
#   restore-files.sh [--snapshot ID|latest] [--offsite] [--include PATH] [--target DIR]
#
# Files are always restored into a separate folder (default /srv/restore/...).
# Copy what you need back into place afterwards, e.g.
#   rsync -a /srv/restore/files-XXXX/opt/procurement/Backend/uploads/ /opt/procurement/Backend/uploads/
# shellcheck source=lib.sh
source "$(dirname "$0")/lib.sh"

snapshot="latest"; target=""; include=(); list=false; repo="$RESTIC_LOCAL_REPO"
while [[ $# -gt 0 ]]; do
  case "$1" in
    --list) list=true; shift ;;
    --offsite) repo="${RESTIC_OFFSITE_REPO:?RESTIC_OFFSITE_REPO is not configured}"; shift ;;
    --snapshot) snapshot="$2"; shift 2 ;;
    --include) include+=(--include "$2"); shift 2 ;;
    --target) target="$2"; shift 2 ;;
    -h|--help) sed -n '2,10p' "$0"; exit 0 ;;
    *) echo "unknown option $1" >&2; exit 2 ;;
  esac
done

r() { restic --repo "$repo" --password-file "$RESTIC_PASSWORD_FILE" "$@"; }

if $list; then
  r snapshots --tag procurement
  exit 0
fi

target="${target:-/srv/restore/files-$(date +%Y%m%d-%H%M%S)}"
mkdir -p "$target"
log "restoring snapshot ${snapshot} from ${repo} into ${target}"
r restore "$snapshot" --target "$target" "${include[@]}"
log "done. Nothing in the live folders was changed."
