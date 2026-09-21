import { useCallback, useEffect, useState } from "react";
import {
  ShieldCheck, ShieldAlert, ShieldX, Database, HardDrive, UploadCloud,
  History, RotateCcw, Play, RefreshCw, Trash2, Clock, CalendarClock, Plug, X,
} from "lucide-react";
import { adminEndpoints } from "../api/adminEndpoints";
import { dialog } from "../utils/dialog";
import "./AdminBackups.css";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const OVERALL = {
  NOT_CONNECTED: { icon: Plug, title: "Backup service not connected", text: "Backups are not running yet. Please ask IT to set up the backup service on the server." },
  HEALTHY:  { icon: ShieldCheck, title: "Backups are healthy", text: "Every required backup has run on time and the last restore test passed." },
  WARNING:  { icon: ShieldAlert, title: "A backup is overdue", text: "One or more backups have not run on schedule. Ask IT to check the server." },
  CRITICAL: { icon: ShieldX,     title: "Backups need attention", text: "A backup has failed or has never run. Data may not be recoverable until this is fixed." },
};

const STATE = {
  OK:             { label: "On schedule",    cls: "ok" },
  OVERDUE:        { label: "Overdue",        cls: "warn" },
  FAILED:         { label: "Failed",         cls: "bad" },
  MISSING:        { label: "Never run",      cls: "bad" },
  NOT_CONFIGURED: { label: "Not set up",     cls: "off" },
};

const KIND_ICON = {
  DB_DUMP: Database,
  FILES: HardDrive,
  OFFSITE: UploadCloud,
  PITR: History,
  PITR_FULL: History,
  RESTORE_TEST: RotateCcw,
};

const RUN_LABEL = {
  DB_DUMP: "Database backup",
  FILES: "Documents & settings",
  OFFSITE: "Offsite copy",
  PITR_FULL: "PITR full",
  PITR_DIFF: "PITR differential",
  PITR_INCR: "PITR incremental",
  RESTORE_TEST: "Restore test",
};

const bytes = (n) => {
  if (n === null || n === undefined || n === "") return "—";
  const v = Number(n);
  if (!Number.isFinite(v)) return "—";
  const u = ["B", "KB", "MB", "GB", "TB"];
  const i = v > 0 ? Math.min(u.length - 1, Math.floor(Math.log(v) / Math.log(1024))) : 0;
  return `${(v / 1024 ** i).toFixed(i ? 1 : 0)} ${u[i]}`;
};

const ago = (d) => {
  if (!d) return "never";
  const mins = Math.max(0, Math.round((Date.now() - new Date(d).getTime()) / 60000));
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const h = Math.round(mins / 60);
  if (h < 48) return `${h} h ago`;
  return `${Math.round(h / 24)} days ago`;
};

const when = (d) =>
  d ? new Date(d).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";

const inTz = (d, tz) =>
  d
    ? new Date(d).toLocaleString("en-GB", {
        weekday: "short", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", timeZone: tz || undefined,
      })
    : "—";

function ScheduleCard({ schedule, onSaved }) {
  const [form, setForm] = useState(schedule);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState(null);

  useEffect(() => setForm(schedule), [schedule]);
  if (!form) return null;

  const dirty = ["daily_enabled", "daily_time", "restore_test_enabled", "restore_test_day", "restore_test_time"]
    .some((k) => String(form[k]) !== String(schedule[k]));
  const set = (k, v) => { setForm((f) => ({ ...f, [k]: v })); setMsg(null); };

  const save = async () => {
    if (!form.daily_enabled) {
      const ok = await dialog.confirm(
        "The server will stop taking daily backups. If something goes wrong, recent work could be lost.",
        { title: "Turn off daily backups?", tone: "danger", confirmText: "Turn off" },
      );
      if (!ok) return;
    }
    setSaving(true);
    try {
      await adminEndpoints.updateBackupSchedule({
        daily_enabled: form.daily_enabled,
        daily_time: form.daily_time,
        restore_test_enabled: form.restore_test_enabled,
        restore_test_day: Number(form.restore_test_day),
        restore_test_time: form.restore_test_time,
      });
      setMsg({ ok: true, text: "Schedule saved. The server uses it from the next check (within a minute)." });
      onSaved();
    } catch (e) {
      setMsg({ ok: false, text: e.response?.data?.message || "Could not save the schedule" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="adm-card">
      <div className="adm-panel-header">
        <h3><CalendarClock size={16} /> Schedule</h3>
        <span className="bk-tz">Times are {schedule.timezone} time</span>
      </div>
      <p className="bk-sched-intro">
        Backups run on the server by themselves at these times. Nobody needs to be logged in.
        If the server is off at that time, the backup runs as soon as it is switched on again.
      </p>

      <div className="bk-sched-grid">
        <div className={`bk-sched ${form.daily_enabled ? "" : "is-off"}`}>
          <div className="bk-sched-head">
            <span>Daily backup</span>
            <button
              type="button"
              className={`adm-switch ${form.daily_enabled ? "is-on" : ""}`}
              role="switch"
              aria-checked={form.daily_enabled}
              aria-label="Daily backup"
              onClick={() => set("daily_enabled", !form.daily_enabled)}
            >
              <span className="adm-switch-knob" />
            </button>
          </div>
          <label className="bk-field">
            Every day at
            <input type="time" value={form.daily_time || ""} disabled={!form.daily_enabled}
              onChange={(e) => set("daily_time", e.target.value)} />
          </label>
          <div className="bk-next">
            {schedule.daily_enabled ? <>Next: <strong>{inTz(schedule.next_backup_at, schedule.timezone)}</strong></> : "Daily backups are off"}
          </div>
        </div>

        <div className={`bk-sched ${form.restore_test_enabled ? "" : "is-off"}`}>
          <div className="bk-sched-head">
            <span>Weekly restore test</span>
            <button
              type="button"
              className={`adm-switch ${form.restore_test_enabled ? "is-on" : ""}`}
              role="switch"
              aria-checked={form.restore_test_enabled}
              aria-label="Weekly restore test"
              onClick={() => set("restore_test_enabled", !form.restore_test_enabled)}
            >
              <span className="adm-switch-knob" />
            </button>
          </div>
          <div className="bk-field-row">
            <label className="bk-field">
              Day
              <select value={form.restore_test_day} disabled={!form.restore_test_enabled}
                onChange={(e) => set("restore_test_day", Number(e.target.value))}>
                {DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}
              </select>
            </label>
            <label className="bk-field">
              At
              <input type="time" value={form.restore_test_time || ""} disabled={!form.restore_test_enabled}
                onChange={(e) => set("restore_test_time", e.target.value)} />
            </label>
          </div>
          <div className="bk-next">
            {schedule.restore_test_enabled ? <>Next: <strong>{inTz(schedule.next_restore_test_at, schedule.timezone)}</strong></> : "Restore tests are off"}
          </div>
        </div>
      </div>

      <div className="bk-sched-foot">
        <span className={`bk-sched-msg ${msg ? (msg.ok ? "ok" : "bad") : ""}`}>
          {msg ? msg.text : schedule.updated_by_name ? `Last changed by ${schedule.updated_by_name}, ${when(schedule.updated_at)}` : ""}
        </span>
        <div className="bk-sched-actions">
          {dirty && (
            <button type="button" className="bk-btn light" onClick={() => { setForm(schedule); setMsg(null); }} disabled={saving}>
              Undo
            </button>
          )}
          <button type="button" className="bk-btn solid" onClick={save} disabled={!dirty || saving}>
            {saving ? "Saving…" : "Save schedule"}
          </button>
        </div>
      </div>
    </div>
  );
}

const took = (a, b) => {
  if (!a || !b) return "—";
  const s = Math.round((new Date(b) - new Date(a)) / 1000);
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`;
};

export default function AdminBackups() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [requesting, setRequesting] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await adminEndpoints.getBackupStatus();
      setData(res.data);
      setError("");
    } catch (e) {
      setError(e.response?.data?.message || "Could not load backup status");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const open = data?.open_request;
  useEffect(() => {
    if (!open) return undefined;
    const t = setInterval(load, 10000);
    return () => clearInterval(t);
  }, [open, load]);

  const runNow = async () => {
    const ok = await dialog.confirm(
      "The server will take a database backup, copy the documents and send them offsite. It usually starts within a minute and runs in the background.",
      { title: "Run a backup now?", confirmText: "Start backup" },
    );
    if (!ok) return;
    setRequesting(true);
    try {
      await adminEndpoints.requestBackup();
      await load();
    } catch (e) {
      dialog.alert(e.response?.data?.message || "Could not queue the backup");
    } finally {
      setRequesting(false);
    }
  };

  const cancelRequest = async () => {
    try {
      await adminEndpoints.cancelBackupRequest(open.id);
    } catch (e) {
      dialog.alert(e.response?.data?.message || "Could not cancel the request");
    }
    load();
  };

  if (loading) return <div className="adm-card">Loading backup status…</div>;
  if (!data) return <div className="adm-card bk-error">{error}</div>;

  const notConnected = data.runs.length === 0;
  const overallKey = notConnected ? "NOT_CONNECTED" : data.overall;
  const overall = OVERALL[overallKey] || OVERALL.CRITICAL;
  const OverallIcon = overall.icon;
  const byKind = Object.fromEntries(data.checks.map((c) => [c.kind, c]));
  const stuck =
    open?.status === "PENDING" && Date.now() - new Date(open.requested_at).getTime() > 3 * 60000;
  const lastReq = data.last_request;

  const tiles = [
    { label: "Database size", value: bytes(data.database_bytes), sub: "live database" },
    { label: "Last database backup", value: ago(byKind.DB_DUMP?.last_success?.finished_at), sub: bytes(byKind.DB_DUMP?.last_success?.size_bytes) },
    { label: "Last offsite copy", value: ago(byKind.OFFSITE?.last_success?.finished_at), sub: byKind.OFFSITE?.last_success?.details || "—" },
    { label: "Last restore test", value: ago(byKind.RESTORE_TEST?.last_success?.finished_at), sub: byKind.RESTORE_TEST?.state === "OK" ? "passed" : "needs attention" },
  ];

  return (
    <div className="bk">
      {error && <div className="adm-card bk-error">{error}</div>}

      <div className={`bk-hero bk-${overallKey.toLowerCase().replace("_", "-")}`}>
        <div className="bk-hero-icon"><OverallIcon size={30} /></div>
        <div className="bk-hero-text">
          <h2>{overall.title}</h2>
          <p>{overall.text}</p>
          <span className="bk-hero-meta">Checked {when(data.generated_at)}</span>
        </div>
        <div className="bk-hero-actions">
          <button type="button" className="bk-btn ghost" onClick={load}>
            <RefreshCw size={15} /> Refresh
          </button>
          <button type="button" className="bk-btn primary" onClick={runNow} disabled={!!open || requesting}>
            <Play size={15} /> {open?.status === "RUNNING" ? "Backup running…" : open ? "Backup queued" : "Run backup now"}
          </button>
        </div>
      </div>

      {open && (
        <div className={`bk-note ${stuck ? "warn" : "info"}`}>
          <Clock size={16} />
          <span className="bk-note-text">
            {stuck
              ? "The backup was requested more than 3 minutes ago but the server has not picked it up. The backup service is not installed or not running on this server."
              : open.status === "RUNNING"
              ? `Backup running since ${when(open.picked_at)} (requested by ${open.requested_by_name || "admin"}).`
              : `Backup requested ${ago(open.requested_at)} by ${open.requested_by_name || "admin"}. Waiting for the server to start it…`}
          </span>
          {open.status === "PENDING" && (
            <button type="button" className="bk-note-btn" onClick={cancelRequest}>
              <X size={14} /> Cancel
            </button>
          )}
        </div>
      )}
      {!open && lastReq?.status === "FAILED" && (
        <div className="bk-note warn">
          <ShieldAlert size={16} /> The last manual backup ({when(lastReq.finished_at)}) failed: {lastReq.message}
        </div>
      )}

      <div className="bk-tiles">
        {tiles.map((t) => (
          <div key={t.label} className="bk-tile">
            <span className="bk-tile-label">{t.label}</span>
            <span className="bk-tile-value">{t.value}</span>
            <span className="bk-tile-sub" title={t.sub}>{t.sub}</span>
          </div>
        ))}
      </div>

      <ScheduleCard schedule={data.schedule} onSaved={load} />

      <div className="adm-card">
        <div className="adm-panel-header"><h3>Protection checks</h3></div>
        <div className="bk-checks">
          {data.checks.map((c) => {
            const s = STATE[c.state] || STATE.MISSING;
            const Icon = KIND_ICON[c.kind] || Database;
            return (
              <div key={c.kind} className={`bk-check ${s.cls}`}>
                <div className="bk-check-icon"><Icon size={18} /></div>
                <div className="bk-check-body">
                  <div className="bk-check-title">
                    {c.label}
                    {c.optional && <span className="bk-optional">optional</span>}
                  </div>
                  <div className="bk-check-sub">
                    {c.last_success
                      ? `Last success ${ago(c.last_success.finished_at)} · expected at least every ${c.max_age_hours >= 48 ? `${Math.round(c.max_age_hours / 24)} days` : `${c.max_age_hours} h`}`
                      : "No successful run yet"}
                  </div>
                  {c.message && c.state !== "OK" && <div className="bk-check-msg">{c.message}</div>}
                </div>
                <span className={`bk-pill ${s.cls}`}>{s.label}</span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="adm-card">
        <div className="adm-panel-header"><h3>Recent backup activity</h3></div>
        {data.runs.length === 0 ? (
          <div className="adm-empty">
            No backup has reported to this system yet. The backup service must be installed on the server
            (see <code>Backend/ops/backup/README.md</code>).
          </div>
        ) : (
          <div className="bk-scroll">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>Type</th>
                  <th>Status</th>
                  <th>Started</th>
                  <th>Duration</th>
                  <th>Size</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {data.runs.map((r) => (
                  <tr key={r.id}>
                    <td className="bk-strong">{RUN_LABEL[r.kind] || r.kind}</td>
                    <td><span className={`bk-pill ${r.status === "SUCCESS" ? "ok" : r.status === "FAILED" ? "bad" : "info"}`}>{r.status.toLowerCase()}</span></td>
                    <td>{when(r.started_at)}</td>
                    <td>{took(r.started_at, r.finished_at)}</td>
                    <td>{bytes(r.size_bytes)}</td>
                    <td className="bk-details" title={r.details || ""}>{r.details || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="bk-grid-2">
        <div className="adm-card">
          <div className="adm-panel-header"><h3>How recovery works</h3></div>
          <ul className="bk-list">
            <li><strong>Deleted documents</strong> are never erased. They stay in the recycle bin on the server and can be brought back.</li>
            <li><strong>Mistakes in data</strong> can be undone by restoring the database to a copy taken before the mistake — or to an exact minute when point-in-time recovery is set up.</li>
            <li><strong>Server failure</strong>: the system is rebuilt on a new server from the offsite copy.</li>
            <li>Restores are done on the server by IT staff using <code>ops/backup/RECOVERY.md</code>. They are intentionally not possible from this web panel.</li>
          </ul>
        </div>
        <div className="adm-card">
          <div className="adm-panel-header"><h3>Recycle bin</h3></div>
          <div className="bk-recycle">
            <Trash2 size={22} />
            <div>
              <div className="bk-recycle-num">
                {(data.recycle_bin?.request_files || 0) + (data.recycle_bin?.urgent_files || 0)}
              </div>
              <div className="bk-recycle-sub">
                removed documents kept ({data.recycle_bin?.request_files || 0} request, {data.recycle_bin?.urgent_files || 0} urgent purchase)
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
