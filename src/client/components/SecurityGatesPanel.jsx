import { useEffect, useRef, useState } from "react";
import {
  ShieldCheck, KeyRound, Copy, Check, Loader2, RotateCcw, Ban, CheckCircle2, Pencil, X, Plus,
  DoorOpen, UserCheck, ScanLine, Smartphone, Link2,
} from "lucide-react";
import Alert from "./Alert";
import { securityAdmin } from "../api/securityEndpoints";
import { dialog } from "../utils/dialog";
import "./MemberDirectory.css";
import "./SupplierPortalPanel.css";
import "./SecurityGatesPanel.css";

const fmt = (d) =>
  d ? new Date(d).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";
const DUTY_HOURS = 16;
const onDuty = (a) => a.last_session_started_at && !a.last_session_ended_at
  && Date.now() - new Date(a.last_session_started_at).getTime() < DUTY_HOURS * 3600 * 1000;

const ACTION = { CHECK: "Checked pass", ENTER: "Vehicle in", EXIT: "Vehicle out" };
const RESULT = {
  VALID: ["Valid", "green"],
  OK: ["Done", "green"],
  NOT_YET: ["Too early", "amber"],
  EXPIRED: ["Expired", "red"],
  CANCELLED: ["Cancelled", "red"],
  NOT_APPROVED: ["Not approved", "red"],
  NOT_FOUND: ["Wrong pass / code", "red"],
};

export default function SecurityGatesPanel() {
  const [accounts, setAccounts] = useState([]);
  const [activity, setActivity] = useState({ sessions: [], scans: [] });
  const [gateFilter, setGateFilter] = useState("");
  const [view, setView] = useState("scans");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(null);
  const [form, setForm] = useState({ gate_name: "", username: "" });
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [credentials, setCredentials] = useState(null);
  const [copied, setCopied] = useState("");
  const credsRef = useRef(null);

  const appUrl = `${window.location.origin}/security`;

  const loadAccounts = async () => {
    const res = await securityAdmin.accounts();
    setAccounts(res.data || []);
  };
  const loadActivity = async (accountId = gateFilter) => {
    const res = await securityAdmin.activity(accountId || null);
    setActivity(res.data || { sessions: [], scans: [] });
  };

  useEffect(() => {
    Promise.all([loadAccounts(), loadActivity("")])
      .catch((err) => setError(err.response?.data?.message || "Could not load the security gate logins."))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (credentials) credsRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [credentials]);

  const run = async (key, fn, message) => {
    setBusy(key);
    setError("");
    setSuccess("");
    try {
      const res = await fn();
      if (message) setSuccess(message);
      await Promise.all([loadAccounts(), loadActivity()]);
      return res;
    } catch (err) {
      setError(err.response?.data?.message || "Something went wrong. Please try again.");
      return null;
    } finally {
      setBusy(null);
    }
  };

  const copy = async (text, key) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      setTimeout(() => setCopied(""), 1500);
    } catch {
      setCopied("");
    }
  };

  const create = async (e) => {
    e.preventDefault();
    const res = await run("create", () => securityAdmin.create(form));
    if (res) {
      setCredentials({ ...res.data, reset: false });
      setForm({ gate_name: "", username: "" });
      setShowForm(false);
    }
  };

  const reset = async (a) => {
    const ok = await dialog.confirm(`${a.gate_name} gets a new password. Every phone signed in with this login is signed out.`, {
      title: "Reset password?", confirmText: "Reset password", tone: "warning",
    });
    if (!ok) return;
    const res = await run(`reset-${a.id}`, () => securityAdmin.resetPassword(a.id));
    if (res) setCredentials({ ...res.data, reset: true });
  };

  const toggle = async (a) => {
    if (a.is_active) {
      const ok = await dialog.confirm(`Security at ${a.gate_name} is signed out and cannot sign in until you turn this login on again.`, {
        title: "Turn off gate login?", confirmText: "Turn off", tone: "warning",
      });
      if (!ok) return;
    }
    run(`toggle-${a.id}`, () => (a.is_active ? securityAdmin.disable(a.id) : securityAdmin.enable(a.id)),
      `${a.gate_name}: login turned ${a.is_active ? "off" : "on"}.`);
  };

  const saveName = async (e) => {
    e.preventDefault();
    const res = await run(`rename-${editing.id}`, () => securityAdmin.rename(editing.id, editing.gate_name), "Gate name saved.");
    if (res) setEditing(null);
  };

  const pickGate = (id) => {
    setGateFilter(id);
    loadActivity(id).catch(() => setError("Could not load the gate activity."));
  };

  if (loading) {
    return <div className="md-card"><div className="md-empty"><Loader2 size={20} className="md-spin" /> Loading…</div></div>;
  }

  const active = accounts.filter((a) => a.is_active);
  const dutyNow = active.filter(onDuty).length;
  const checksToday = accounts.reduce((n, a) => n + (a.scans_today || 0), 0);

  return (
    <div className="md-wrap spa-wrap">
      {error && <Alert type="error">{error}</Alert>}
      {success && <Alert type="success">{success}</Alert>}

      <div className="md-head">
        <div className="md-title">
          <div className="md-title-icon"><ShieldCheck size={22} /></div>
          <div>
            <h2>Security Gates</h2>
            <p>Logins for the security app at the university gates. Each officer types their own name when signing in.</p>
          </div>
        </div>
        <button type="button" className="md-btn md-btn-primary sg-head-btn" onClick={() => setShowForm((v) => !v)}>
          {showForm ? <X size={16} /> : <Plus size={16} />} {showForm ? "Close" : "New gate login"}
        </button>
      </div>

      <div className="md-stats">
        <div className="md-stat accent-blue"><span className="md-stat-icon"><DoorOpen size={19} /></span><span><strong>{active.length}</strong><small>Gate logins</small></span></div>
        <div className="md-stat accent-green"><span className="md-stat-icon"><UserCheck size={19} /></span><span><strong>{dutyNow}</strong><small>Signed in now</small></span></div>
        <div className="md-stat accent-violet"><span className="md-stat-icon"><ScanLine size={19} /></span><span><strong>{checksToday}</strong><small>Gate checks today</small></span></div>
      </div>

      {credentials && (
        <div className="spa-creds" ref={credsRef}>
          <div className="spa-creds-head">
            <CheckCircle2 size={18} />
            <strong>{credentials.reset ? `New password for ${credentials.gate_name}` : `Login created for ${credentials.gate_name}`}</strong>
            <button type="button" className="md-btn md-btn-ghost spa-small-btn" onClick={() => setCredentials(null)}>Done</button>
          </div>
          <p>Give these to the security officers at this gate. The password is shown only once.</p>
          <div className="spa-creds-grid">
            <span>App / website</span><code>{appUrl}</code>
            <button type="button" className="md-icon-btn" title="Copy" onClick={() => copy(appUrl, "url")}>{copied === "url" ? <Check size={15} /> : <Copy size={15} />}</button>
            <span>Username</span><code>{credentials.username}</code>
            <button type="button" className="md-icon-btn" title="Copy" onClick={() => copy(credentials.username, "user")}>{copied === "user" ? <Check size={15} /> : <Copy size={15} />}</button>
            <span>Password</span><code className="spa-pass">{credentials.password}</code>
            <button type="button" className="md-icon-btn" title="Copy" onClick={() => copy(credentials.password, "pass")}>{copied === "pass" ? <Check size={15} /> : <Copy size={15} />}</button>
          </div>
          <small>Every officer types their own name each time they sign in, so you can see who checked each vehicle.</small>
        </div>
      )}

      {showForm && (
        <form className="md-card sg-form" onSubmit={create}>
          <div className="md-grid">
            <label className="md-field">
              <span className="sg-label">Gate name</span>
              <input className="md-input no-icon" placeholder="Main Gate - Kuliyapitiya" value={form.gate_name} maxLength={80}
                onChange={(e) => setForm({ ...form, gate_name: e.target.value })} required />
            </label>
            <label className="md-field">
              <span className="sg-label">Username</span>
              <input className="md-input no-icon" placeholder="maingate" value={form.username} maxLength={40} autoCapitalize="none"
                onChange={(e) => setForm({ ...form, username: e.target.value.toLowerCase().replace(/\s/g, "") })} required />
            </label>
          </div>
          <div className="sg-form-foot">
            <span className="md-muted">One login for each gate. A password is made for you.</span>
            <button type="submit" className="md-btn md-btn-primary" disabled={busy === "create"}>
              {busy === "create" ? <Loader2 size={16} className="md-spin" /> : <KeyRound size={16} />} Create gate login
            </button>
          </div>
        </form>
      )}

      <div className="md-card">
        <div className="sg-applink">
          <Smartphone size={16} />
          <span>Security officers open <code>{appUrl}</code> on the gate phone, or install the security app (APK).</span>
          <button type="button" className="md-icon-btn" title="Copy" onClick={() => copy(appUrl, "applink")}>{copied === "applink" ? <Check size={15} /> : <Link2 size={15} />}</button>
        </div>
        {accounts.length === 0 ? (
          <div className="md-empty">
            <DoorOpen size={28} color="var(--gray-400)" />
            <strong>No gate logins yet</strong>
            <span>Create one login for each university gate.</span>
          </div>
        ) : (
          <div className="md-table-wrap">
            <table className="md-table">
              <thead>
                <tr><th>Gate</th><th>Status</th><th>Last officer</th><th>Checks today</th><th style={{ textAlign: "right" }}>Actions</th></tr>
              </thead>
              <tbody>
                {accounts.map((a) => (
                  <tr key={a.id} className={`md-row ${a.is_active ? "is-active" : "is-gray"}`}>
                    <td>
                      {editing?.id === a.id ? (
                        <form className="sg-rename" onSubmit={saveName}>
                          <input className="md-input no-icon" value={editing.gate_name} maxLength={80} autoFocus
                            onChange={(e) => setEditing({ ...editing, gate_name: e.target.value })} />
                          <button type="submit" className="md-icon-btn ok" title="Save" disabled={!!busy}><Check size={15} /></button>
                          <button type="button" className="md-icon-btn" title="Cancel" onClick={() => setEditing(null)}><X size={15} /></button>
                        </form>
                      ) : (
                        <div className="spa-supplier">
                          <strong>{a.gate_name}</strong>
                          <span>Username: {a.username}</span>
                        </div>
                      )}
                    </td>
                    <td>
                      {!a.is_active ? <span className="md-status gray">Off</span>
                        : onDuty(a) ? <span className="md-status green">Signed in</span>
                          : <span className="md-status amber">Not signed in</span>}
                    </td>
                    <td>
                      {a.last_guard_name ? (
                        <div className="spa-supplier">
                          <strong>{a.last_guard_name}</strong>
                          <span className="md-muted">{fmt(a.last_session_started_at)}</span>
                        </div>
                      ) : <span className="md-muted">Never signed in</span>}
                    </td>
                    <td>{a.scans_today || 0}</td>
                    <td>
                      <div className="md-actions">
                        <button type="button" className="md-icon-btn edit" title="Change gate name" disabled={!!busy}
                          onClick={() => setEditing({ id: a.id, gate_name: a.gate_name })}><Pencil size={15} /></button>
                        <button type="button" className="md-icon-btn edit" title="Reset password" disabled={!!busy} onClick={() => reset(a)}>
                          <RotateCcw size={15} />
                        </button>
                        {a.is_active ? (
                          <button type="button" className="md-icon-btn warn" title="Turn off login" disabled={!!busy} onClick={() => toggle(a)}><Ban size={15} /></button>
                        ) : (
                          <button type="button" className="md-icon-btn ok" title="Turn on login" disabled={!!busy} onClick={() => toggle(a)}><CheckCircle2 size={15} /></button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {accounts.length > 0 && (
        <div className="md-card">
          <div className="md-toolbar">
            <div className="md-chips">
              <button type="button" className={`md-chip ${view === "scans" ? "active" : ""}`} onClick={() => setView("scans")}>Gate activity</button>
              <button type="button" className={`md-chip ${view === "sessions" ? "active" : ""}`} onClick={() => setView("sessions")}>Officer sign-ins</button>
            </div>
            <select className="md-input md-select sg-gate-select" value={gateFilter} onChange={(e) => pickGate(e.target.value)} aria-label="Gate">
              <option value="">All gates</option>
              {accounts.map((a) => <option key={a.id} value={a.id}>{a.gate_name}</option>)}
            </select>
          </div>

          {view === "scans" ? (
            activity.scans.length === 0 ? (
              <div className="md-empty"><ScanLine size={26} color="var(--gray-400)" /><span>No gate checks yet.</span></div>
            ) : (
              <div className="md-table-wrap">
                <table className="md-table">
                  <thead><tr><th>Time</th><th>Gate</th><th>Officer</th><th>Gate pass</th><th>Vehicle</th><th>What</th><th>Result</th></tr></thead>
                  <tbody>
                    {activity.scans.map((s) => {
                      const [label, tone] = RESULT[s.result] || [s.result, "gray"];
                      return (
                        <tr key={s.id} className="md-row is-active">
                          <td className="sg-nowrap">{fmt(s.created_at)}</td>
                          <td>{s.gate_name}</td>
                          <td>{s.guard_name}</td>
                          <td>
                            {s.pass_number ? (
                              <div className="spa-supplier"><strong>{s.pass_number}</strong><span className="md-muted">{s.supplier_name}</span></div>
                            ) : <span className="md-muted">{s.entered_code === "QR" ? "Unknown QR code" : s.entered_code || "—"}</span>}
                          </td>
                          <td>{s.vehicle_number || "—"}</td>
                          <td>{ACTION[s.action] || s.action}</td>
                          <td><span className={`sg-result ${tone}`}>{label}</span></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )
          ) : activity.sessions.length === 0 ? (
            <div className="md-empty"><UserCheck size={26} color="var(--gray-400)" /><span>No sign-ins yet.</span></div>
          ) : (
            <div className="md-table-wrap">
              <table className="md-table">
                <thead><tr><th>Officer</th><th>Gate</th><th>Signed in</th><th>Last active</th><th>Signed out</th><th>Checks</th></tr></thead>
                <tbody>
                  {activity.sessions.map((s) => (
                    <tr key={s.id} className="md-row is-active">
                      <td><strong>{s.guard_name}</strong></td>
                      <td>{s.gate_name}</td>
                      <td className="sg-nowrap">{fmt(s.started_at)}</td>
                      <td className="sg-nowrap">{fmt(s.last_seen_at)}</td>
                      <td className="sg-nowrap">{s.ended_at ? fmt(s.ended_at) : <span className="md-muted">—</span>}</td>
                      <td>{s.scans}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
