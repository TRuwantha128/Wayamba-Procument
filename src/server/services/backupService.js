import { backupRepository as repo, BACKUP_KINDS } from "../repositories/backupRepository.js";
import { adminRepository } from "../repositories/adminRepository.js";
import { ApiError } from "../utils/apiError.js";

const parseTime = (value, label) => {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(value || "").trim());
  if (!m) throw new ApiError(400, `${label} must be in HH:MM format`);
  return `${m[1]}:${m[2]}`;
};

const hhmm = (t) => (t ? String(t).slice(0, 5) : null);

const formatSchedule = (s) =>
  s && {
    daily_enabled: s.daily_enabled,
    daily_time: hhmm(s.daily_time),
    restore_test_enabled: s.restore_test_enabled,
    restore_test_day: s.restore_test_day,
    restore_test_time: hhmm(s.restore_test_time),
    timezone: s.timezone,
    next_backup_at: s.daily_enabled ? s.daily_next_slot : null,
    next_restore_test_at: s.restore_test_enabled ? s.test_next_slot : null,
    backup_due_now: s.daily_due,
    updated_at: s.updated_at,
    updated_by_name: s.updated_by_name,
  };

const hoursSince = (d) => (d ? (Date.now() - new Date(d).getTime()) / 36e5 : Infinity);

export const backupService = {
  async status() {
    const [latest, lastOk, runs, openRequest, lastRequest, dbBytes, recycle, schedule] = await Promise.all([
      repo.latestPerKind(),
      repo.lastSuccessPerKind(),
      repo.recentRuns(),
      repo.openRequest(),
      repo.lastRequest(),
      repo.databaseSize(),
      repo.recycleBinCounts(),
      repo.schedule(),
    ]);

    const newest = (rows, kinds, field) =>
      rows
        .filter((r) => kinds.includes(r.kind))
        .sort((a, b) => new Date(b[field]) - new Date(a[field]))[0] || null;

    const checks = Object.entries(BACKUP_KINDS).map(([kind, def]) => {
      const last = newest(latest, def.kinds, "started_at");
      const ok = newest(lastOk, def.kinds, "finished_at");
      const age = hoursSince(ok?.finished_at);
      let state = "OK";
      let message = null;
      const configured = newest(latest, def.configuredBy || def.kinds, "started_at");
      if (!configured && def.optional) {
        state = "NOT_CONFIGURED";
        message = "Not set up on this server";
      } else if (!ok) {
        state = "MISSING";
        message = last?.status === "FAILED" ? last.details || "Has never succeeded" : "Never completed on this server";
      } else if (last?.status === "FAILED") {
        state = "FAILED";
        message = last.details || "The last run failed";
      } else if (age > def.maxAgeHours) {
        state = "OVERDUE";
        message = `Last success was ${Math.floor(age)} hours ago`;
      }
      return {
        kind,
        label: def.label,
        optional: !!def.optional,
        state,
        message,
        max_age_hours: def.maxAgeHours,
        last_run: last,
        last_success: ok,
      };
    });

    const agentSeen = runs.length > 0 ? runs[0].started_at : null;
    const overall = checks.some((c) => c.state === "FAILED" || c.state === "MISSING")
      ? "CRITICAL"
      : checks.some((c) => c.state === "OVERDUE")
      ? "WARNING"
      : "HEALTHY";

    return {
      overall,
      checks,
      runs,
      open_request: openRequest,
      last_request: lastRequest,
      database_bytes: dbBytes,
      agent_last_seen: agentSeen,
      recycle_bin: recycle,
      schedule: formatSchedule(schedule),
      generated_at: new Date().toISOString(),
    };
  },

  async getSchedule() {
    return formatSchedule(await repo.schedule());
  },

  async updateSchedule(admin, body) {
    const fields = {
      daily_enabled: body.daily_enabled !== false,
      daily_time: parseTime(body.daily_time, "Daily backup time"),
      restore_test_enabled: body.restore_test_enabled !== false,
      restore_test_day: Number(body.restore_test_day),
      restore_test_time: parseTime(body.restore_test_time, "Restore test time"),
    };
    if (!Number.isInteger(fields.restore_test_day) || fields.restore_test_day < 0 || fields.restore_test_day > 6) {
      throw new ApiError(400, "Choose a valid day for the restore test");
    }
    await repo.updateSchedule(fields, admin.id);
    await adminRepository.logAction(admin.id, "BACKUP_SCHEDULE_UPDATED", "backup_settings", 1, fields);
    return this.getSchedule();
  },

  async cancelRequest(admin, id) {
    const cancelled = await repo.cancelRequest(Number(id));
    if (!cancelled) throw new ApiError(409, "Only a backup that has not started yet can be cancelled");
    await adminRepository.logAction(admin.id, "BACKUP_REQUEST_CANCELLED", "backup_request", cancelled.id, {});
    return cancelled;
  },

  async requestBackup(admin) {
    const open = await repo.openRequest();
    if (open) throw new ApiError(409, "A backup is already queued or running");
    const created = await repo.createRequest(admin.id);
    await adminRepository.logAction(admin.id, "BACKUP_REQUESTED", "backup_request", created.id, {});
    return created;
  },
};
