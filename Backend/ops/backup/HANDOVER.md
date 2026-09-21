# Handover Checklist — Backup & Recovery

For the university IT team taking over the procurement system.

## One-time setup

- [ ] Backup storage is on a separate disk from the database (`/srv/backups`)
- [ ] `install.sh` run (with `--pitr` if PostgreSQL runs on this server)
- [ ] `/etc/procurement-backup/backup.env` filled in and `chmod 600`
- [ ] Backup database role created (`config/backup-role.sql`)
- [ ] Offsite repository configured and reachable (`RESTIC_OFFSITE_REPO`)
- [ ] Restic password printed, sealed, stored in the safe — date: ________
- [ ] pgBackRest cipher passphrase printed, sealed, stored in the safe — date: ________
- [ ] Backup time and restore-test day set in Admin → Backup & Recovery → Schedule
- [ ] First backup and restore test passed; Admin panel shows *healthy*
- [ ] `ALERT_EMAIL` or `HEALTHCHECK_URL` set and a test alert received
- [ ] Uptime monitor watching `https://<server>/api/health`

## Agreed targets

| | Target | Achieved by |
|---|---|---|
| Maximum data loss (RPO) | 5 minutes with PITR / 24 hours without | WAL archiving / nightly dump |
| Maximum downtime (RTO) | ______ hours | RECOVERY.md Scenario D |
| Retention | 14 daily, 8 weekly, 24 monthly, 7 yearly | `backup.env` |

## Routine

| How often | Who | Task |
|---|---|---|
| Weekly | IT | Glance at Admin → Backup & Recovery |
| Monthly | IT | `sudo procurement-restore-files --list --offsite` works |
| Every 6 months | IT + system owner | Full recovery drill on a spare VM (Scenario D), record the time taken |
| Yearly | IT | Confirm the sealed passwords still open the backups |
| After PostgreSQL upgrade | IT | Install the matching `postgresql-client`, run a backup and restore test |

## Contacts

| Role | Name | Phone / e-mail |
|---|---|---|
| System owner | | |
| Server administrator | | |
| Database administrator | | |
| Offsite storage provider | | |
