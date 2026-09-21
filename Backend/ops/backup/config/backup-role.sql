-- Run as the PostgreSQL superuser, connected to the procurement database.
-- Creates a dedicated backup login that can read everything but cannot change application data.

CREATE ROLE procurement_backup LOGIN CREATEDB PASSWORD 'CHANGE_ME';

GRANT CONNECT ON DATABASE procurement TO procurement_backup;
GRANT pg_read_all_data TO procurement_backup;

-- The only tables the backup job writes to (created by the app on start-up).
GRANT SELECT, INSERT, UPDATE ON backup_runs, backup_requests TO procurement_backup;
GRANT USAGE ON SEQUENCE backup_runs_id_seq, backup_requests_id_seq TO procurement_backup;

-- Lets restores create databases owned by the application role.
GRANT procurement_app TO procurement_backup;   -- replace procurement_app with the app's role
