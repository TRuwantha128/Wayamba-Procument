#!/usr/bin/env bash
# Installs the procurement backup system on an Ubuntu/Debian server.
#   sudo ./install.sh            file + database backups
#   sudo ./install.sh --pitr     also installs pgBackRest for point-in-time recovery
set -Eeuo pipefail

if [[ $EUID -ne 0 ]]; then echo "Run as root: sudo $0" >&2; exit 1; fi
here="$(cd "$(dirname "$0")" && pwd)"
with_pitr=false
[[ "${1:-}" == "--pitr" ]] && with_pitr=true

LIB=/usr/local/lib/procurement-backup
ETC=/etc/procurement-backup

echo "==> Installing packages"
apt-get update -qq
pkgs=(restic curl ca-certificates)
command -v psql >/dev/null 2>&1 || pkgs+=(postgresql-client)
$with_pitr && pkgs+=(pgbackrest)
DEBIAN_FRONTEND=noninteractive apt-get install -y -qq "${pkgs[@]}"
restic self-update >/dev/null 2>&1 || true

echo "==> Installing scripts to $LIB (root-owned so the web app cannot change them)"
install -d -m 755 "$LIB/bin"
install -m 755 "$here"/bin/*.sh "$LIB/bin/"
ln -sf "$LIB/bin/status.sh"        /usr/local/sbin/procurement-backup-status
ln -sf "$LIB/bin/restore-db.sh"    /usr/local/sbin/procurement-restore-db
ln -sf "$LIB/bin/restore-files.sh" /usr/local/sbin/procurement-restore-files
ln -sf "$LIB/bin/full-backup.sh"   /usr/local/sbin/procurement-backup-now
ln -sf "$LIB/bin/restore-test.sh"  /usr/local/sbin/procurement-restore-test

echo "==> Configuration in $ETC"
install -d -m 700 "$ETC"
if [[ ! -f "$ETC/backup.env" ]]; then
  install -m 600 "$here/config/backup.env.example" "$ETC/backup.env"
  echo "    created $ETC/backup.env  <-- EDIT THIS FILE"
else
  echo "    kept existing $ETC/backup.env"
fi
if [[ ! -f "$ETC/restic.password" ]]; then
  head -c 48 /dev/urandom | base64 | tr -d '\n' > "$ETC/restic.password"
  chmod 600 "$ETC/restic.password"
  echo "    generated $ETC/restic.password  <-- PRINT IT AND STORE IT IN THE SAFE"
fi

# shellcheck source=/dev/null
backup_root="$(set -a; source "$ETC/backup.env"; echo "${BACKUP_ROOT:-/srv/backups/procurement}")"
install -d -m 700 "$backup_root" "$backup_root/db"
install -d -m 700 /srv/restore

if $with_pitr; then
  install -d -o postgres -g postgres -m 750 /var/spool/pgbackrest /var/log/pgbackrest /srv/backups/pgbackrest
  if [[ ! -f /etc/pgbackrest/pgbackrest.conf ]] || ! grep -q '^\[procurement\]' /etc/pgbackrest/pgbackrest.conf; then
    install -d -m 755 /etc/pgbackrest
    install -m 640 -g postgres "$here/config/pgbackrest.conf.example" /etc/pgbackrest/pgbackrest.conf
    echo "    created /etc/pgbackrest/pgbackrest.conf  <-- EDIT pg1-path and repo1-cipher-pass"
  fi
fi

echo "==> Installing systemd timers"
# Older versions used fixed-time timers; the schedule now comes from the admin panel.
for old in procurement-backup-nightly procurement-backup-restore-test procurement-backup-requests; do
  systemctl disable --now "${old}.timer" >/dev/null 2>&1 || true
  rm -f "/etc/systemd/system/${old}.timer" "/etc/systemd/system/${old}.service"
done
for unit in procurement-backup-scheduler procurement-backup-pitr-full procurement-backup-pitr-diff; do
  install -m 644 "$here/systemd/${unit}.service" "$here/systemd/${unit}.timer" /etc/systemd/system/
done
systemctl daemon-reload
systemctl enable --now procurement-backup-scheduler.timer
if $with_pitr; then
  systemctl enable --now procurement-backup-pitr-full.timer procurement-backup-pitr-diff.timer
fi

cat <<MSG

Installed. Next steps (see README.md):
  1. Edit $ETC/backup.env  (database URL, folders, offsite repository)
  2. Create the backup database role: config/backup-role.sql
  3. Run the first backup:      sudo procurement-backup-now
  4. Run the first restore test: sudo procurement-restore-test
  5. Check:                     sudo procurement-backup-status
$($with_pitr && echo "  6. Point-in-time recovery: README.md section 5")
MSG
