# Procurement System — Backup & Recovery

This folder protects everything the procurement system cannot recreate:

| What | Where it lives | How it is protected |
|---|---|---|
| Database (requests, approvals, POs, users) | PostgreSQL | Nightly compressed dump **+** optional point-in-time recovery (pgBackRest) |
| Uploaded documents (quotations, delivery notes, attachments) | `Backend/uploads/` | Encrypted, versioned snapshots (restic) |
| Application secrets | `Backend/.env` | Included in the encrypted snapshots |
| Offsite copy | Another building / server / S3 storage | Encrypted restic copy after every nightly run |
| Proof that backups work | — | Automatic weekly restore test into a scratch database |

Everything reports to the database, so the **Admin panel → Backup & Recovery** page shows
whether each part is healthy. The web application never runs backup or restore commands itself;
it can only *ask* for a backup, which a system service on the server picks up.

Deleted request documents and urgent-purchase files are no longer erased — they are marked
as deleted and the file stays on disk, so they are included in backups and can be recovered.

---

## 1. Requirements

* Ubuntu 22.04 / 24.04 (or Debian 12) server, root access
* PostgreSQL 14 or newer
* `pg_dump` **must be the same major version or newer than the PostgreSQL server**
  (install `postgresql-client-16` for a PostgreSQL 16 server)
* A second disk or mount for `/srv/backups` (recommended)
* An offsite location: SFTP account on another university server, a restic REST server,
  or S3-compatible storage

## 2. Install

> Copied the project from Windows? Convert line endings first:
> `sudo apt install dos2unix && find . -type f \( -name '*.sh' -o -name '*.service' -o -name '*.timer' -o -name '*.example' \) -exec dos2unix {} +`

```bash
cd /opt/procurement/Backend/ops/backup
sudo bash install.sh        # add --pitr to also install point-in-time recovery
```

The installer:

* copies the scripts to `/usr/local/lib/procurement-backup/` (root-owned — the web app user
  cannot modify them)
* creates `/etc/procurement-backup/backup.env` and a random `restic.password`
* installs and starts the systemd timers
* adds these commands:

| Command | Purpose |
|---|---|
| `sudo procurement-backup-now` | Run a full backup immediately |
| `sudo procurement-backup-status` | Show the last 25 backup runs |
| `sudo procurement-restore-test` | Run the restore test now |
| `sudo procurement-restore-db` | Restore the database (see RECOVERY.md) |
| `sudo procurement-restore-files` | Restore documents (see RECOVERY.md) |

## 3. Configure

1. **Database role** — as the PostgreSQL superuser, run `config/backup-role.sql`
   (change the password and the application role name first).
2. **Edit `/etc/procurement-backup/backup.env`** — database URLs, folders, offsite repository.
3. **Protect the restic password.** Print `/etc/procurement-backup/restic.password`, seal it
   in an envelope and store it in the university safe. *Without this password no backup can
   ever be opened.*
4. **Offsite** — for an SFTP target, create an SSH key for root and add it to the backup account:
   ```bash
   sudo ssh-keygen -t ed25519 -N "" -f /root/.ssh/id_ed25519
   sudo ssh-copy-id backup@BACKUP_SERVER
   ```
   For ransomware protection, run `rest-server --append-only` on the offsite machine and set
   `OFFSITE_PRUNE=false`; then prune on that machine only.
5. **First run**
   ```bash
   sudo procurement-backup-now
   sudo procurement-restore-test
   sudo procurement-backup-status
   ```
   The Admin panel should now show *Backups are healthy* (point-in-time items show *Not set up*
   until section 5 is done).

## 4. Schedule

The **daily backup time** and the **weekly restore test day/time** are chosen in
**Admin panel → Backup & Recovery → Schedule** (default 01:30 daily, restore test Sunday 04:00,
Sri Lanka time). Nobody needs to be logged in: the server checks the schedule every minute.
If the server was switched off at the scheduled time, the job runs as soon as it is back on.

| Timer | When | Job |
|---|---|---|
| `procurement-backup-scheduler` | every minute | runs the admin schedule (dump → encrypted snapshot → offsite copy, weekly restore test) and "Run backup now" requests |
| `procurement-backup-pitr-full` | Sunday 00:30 | full pgBackRest backup (if enabled) |
| `procurement-backup-pitr-diff` | Mon–Sat 00:30 | differential pgBackRest backup (if enabled) |

Check them with `systemctl list-timers 'procurement-backup-*'`.
Logs: `journalctl -u procurement-backup-scheduler -n 100`.

Retention (change in `backup.env`): dumps 14 days (at least 7 kept); snapshots
14 daily, 8 weekly, 24 monthly, 7 yearly.

## 5. Point-in-time recovery (recommended)

Nightly dumps can lose up to a day of work. Point-in-time recovery (PITR) continuously ships
the database's change log, so the database can be restored to **any minute** — for example
to one minute before someone deleted records. Data at risk drops to about 5 minutes.

PostgreSQL must run on this server.

```bash
sudo bash install.sh --pitr
sudo nano /etc/pgbackrest/pgbackrest.conf        # set pg1-path and a long repo1-cipher-pass
sudo cp config/postgresql-archiving.conf.example /etc/postgresql/16/main/conf.d/procurement-archiving.conf
sudo systemctl restart postgresql
sudo -u postgres pgbackrest --stanza=procurement stanza-create
sudo -u postgres pgbackrest --stanza=procurement check
sudo sed -i 's/^ENABLE_PITR=.*/ENABLE_PITR=true/' /etc/procurement-backup/backup.env
sudo /usr/local/lib/procurement-backup/bin/pitr-backup.sh full
```

Store `repo1-cipher-pass` in the safe together with the restic password.
For an offsite PITR copy, fill in the `repo2-*` lines in `pgbackrest.conf`.

## 6. Alerts

* `ALERT_EMAIL` — failure e-mails (requires a working `mail` command, e.g. `apt install mailutils`
  configured for the university mail relay).
* `HEALTHCHECK_URL` — a push monitor in Uptime Kuma / Healthchecks.io. The monitor alerts if a
  success ping stops arriving, which also catches a server that is completely down.
* The API exposes `GET /api/health` (checks the database). Point an uptime monitor at it.

## 7. Moving to a new server

Install the application, PostgreSQL and this folder on the new server, copy
`/etc/procurement-backup/` (including the password file) and follow
**RECOVERY.md → Scenario D**.
