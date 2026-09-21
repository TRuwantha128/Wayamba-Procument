# Recovery Runbook — Procurement System

Keep a printed copy of this document with the sealed backup passwords.

**Golden rules**

1. Stay calm and **do not delete anything** — not the broken database, not the uploads folder.
2. Restore into a *new* database or folder first, check it, then switch over.
3. Write down what happened and when (the time matters for point-in-time recovery).
4. After any recovery, run `sudo procurement-backup-now` so the recovered state is backed up.

Service names used below: `procurement-api` (Node backend) and `postgresql`.
Adjust if the server uses different names.

---

## Where are the backups?

| Backup | Location | List them with |
|---|---|---|
| Database dumps | `/srv/backups/procurement/db/` | `sudo procurement-restore-db --list` |
| Document snapshots (local) | `/srv/backups/procurement/restic` | `sudo procurement-restore-files --list` |
| Document snapshots (offsite) | `RESTIC_OFFSITE_REPO` in backup.env | `sudo procurement-restore-files --list --offsite` |
| Point-in-time | `/srv/backups/pgbackrest` | `sudo -u postgres pgbackrest --stanza=procurement info` |

Passwords: `/etc/procurement-backup/restic.password` and `repo1-cipher-pass` in
`/etc/pgbackrest/pgbackrest.conf`. Paper copies are in the university safe.

---

## Scenario A — A document was deleted by mistake

Deleted request documents are kept on disk and in the database (`deleted_at` is set).

```sql
-- find it
SELECT id, purchase_request_id, original_name, deleted_at, deleted_by
FROM request_attachments WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC;

-- bring it back
UPDATE request_attachments SET deleted_at = NULL, deleted_by = NULL WHERE id = <ID>;
```

Urgent-purchase files work the same way in the `urgent_procurement_files` table.

If the file itself is missing from disk, restore it from a snapshot (Scenario C).

## Scenario B — Wrong data was saved or records were deleted

**B1. With point-in-time recovery (to the exact minute)**

1. Find the time *just before* the mistake, e.g. `2026-09-16 14:13:00+05:30`.
2. Stop the application: `sudo systemctl stop procurement-api`
3. Stop the database and restore:
   ```bash
   sudo systemctl stop postgresql
   sudo -u postgres pgbackrest --stanza=procurement --delta \
        --type=time --target="2026-09-16 14:13:00+05:30" --target-action=promote restore
   sudo systemctl start postgresql
   ```
4. Check the data with `psql`, then `sudo systemctl start procurement-api`.
5. Take a fresh full backup: `sudo /usr/local/lib/procurement-backup/bin/pitr-backup.sh full`

This returns the **whole database** to that minute; work entered after it is lost. To keep later
work, instead restore to a separate data directory on another machine (`--pg1-path=...`), then
copy only the affected rows back.

**B2. From a nightly dump (to last night)**

Restore into a separate database and copy back only what is needed:
```bash
sudo procurement-restore-db --list
sudo procurement-restore-db --dump /srv/backups/procurement/db/procurement-YYYYMMDD-HHMMSS.dump
# -> creates procurement_restored_<timestamp>; compare and copy rows back with psql
```

## Scenario C — Documents folder lost or damaged

```bash
sudo procurement-restore-files --list                       # choose a snapshot
sudo procurement-restore-files --snapshot latest            # restores to /srv/restore/files-<time>
# check the files, then copy them back:
sudo rsync -a /srv/restore/files-<time>/opt/procurement/Backend/uploads/ /opt/procurement/Backend/uploads/
sudo chown -R <app-user>:<app-user> /opt/procurement/Backend/uploads
```

If the local backup disk is also gone, add `--offsite`.
A single file: `--include /opt/procurement/Backend/uploads/requests/<name>`.

## Scenario D — The server is dead (full rebuild)

1. Prepare a new Ubuntu server with the same PostgreSQL major version.
2. Install PostgreSQL, Node.js, and deploy the application code from Git to
   `/opt/procurement` (do **not** start it yet).
3. Recreate `/etc/procurement-backup/backup.env` and `restic.password` (from the safe).
4. Install the backup tools: `sudo bash /opt/procurement/Backend/ops/backup/install.sh`
5. Restore the documents and settings from **offsite**:
   ```bash
   sudo procurement-restore-files --offsite --snapshot latest --target /srv/restore/rebuild
   sudo rsync -a /srv/restore/rebuild/opt/procurement/Backend/uploads/ /opt/procurement/Backend/uploads/
   sudo cp /srv/restore/rebuild/opt/procurement/Backend/.env /opt/procurement/Backend/.env
   ```
6. Restore the database. The snapshot contains the latest dump:
   ```bash
   sudo mkdir -p /srv/backups/procurement/db
   sudo cp /srv/restore/rebuild/srv/backups/procurement/db/*.dump* /srv/backups/procurement/db/
   sudo -u postgres createuser --login --pwprompt procurement_app   # the app's database role
   sudo procurement-restore-db --target-db procurement               # allowed because it does not exist yet
   ```
   (If PITR had an offsite `repo2`, restoring with pgBackRest from repo2 gives newer data:
   `pgbackrest --stanza=procurement --repo=2 restore`.)
7. Start the app: `sudo systemctl start procurement-api`, check `https://<server>/api/health`.
8. Log in, open a few requests and documents, then run `sudo procurement-backup-now`.

## Scenario E — Ransomware or a compromised server

1. Disconnect the server from the network. Do not pay, do not reuse it.
2. Rebuild on a clean server (Scenario D) using the **offsite** copy only.
3. Pick a snapshot from **before** the attack (`--list --offsite`, then `--snapshot <id>`).
4. Change every password: database, `JWT_SECRET` in `.env` (all users will need to log in again),
   admin accounts, and the offsite credentials.

## Scenario F — Replace the live database with a dump

Only when the live database is unusable:

```bash
sudo systemctl stop procurement-api
sudo procurement-restore-db --replace-live            # asks you to type the database name
sudo systemctl start procurement-api
```

The old database is **kept** as `procurement_before_restore_<time>`. Drop it only after
everyone agrees the restore is correct:
`sudo -u postgres dropdb procurement_before_restore_<time>`

---

## After every recovery

- [ ] Application opens, users can log in, recent requests visible
- [ ] Documents open from a request
- [ ] `sudo procurement-backup-now` completed
- [ ] `sudo procurement-restore-test` passed
- [ ] Admin panel → Backup & Recovery shows healthy
- [ ] Incident written up (what happened, time, what was restored, data lost)
