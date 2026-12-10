import { useEffect, useMemo, useRef, useState } from "react";
import {
  KeyRound, Link2, Copy, Check, Loader2, Search, UserPlus, RotateCcw, Ban, CheckCircle2,
  XCircle, Building2, Mail, Phone, MapPin, Hash, User, Clock, Inbox, ShieldCheck, ChevronDown, ChevronUp,
} from "lucide-react";
import Alert from "./Alert";
import { supplierPortalAdmin } from "../api/supplierPortalEndpoints";
import { dialog } from "../utils/dialog";
import "./MemberDirectory.css";
import "./SupplierPortalPanel.css";

const fmtDate = (d) =>
  d ? new Date(d).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";

const loginState = (row) => {
  if (!row.account_id) return { label: "No login", tone: "gray" };
  if (row.supplier_active === false) return { label: "Supplier inactive", tone: "gray" };
  if (row.status === "disabled") return { label: "Disabled", tone: "gray" };
  if (row.must_change_password) return { label: "Must change password", tone: "amber" };
  return { label: "Active", tone: "green" };
};

export default function SupplierPortalPanel({ categories = [] }) {
  const [data, setData] = useState({ selfRegistration: false, logins: [], registrations: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(null);
  const [credentials, setCredentials] = useState(null);
  const [copied, setCopied] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [reviewing, setReviewing] = useState(null);
  const [showHistory, setShowHistory] = useState(false);
  const credsRef = useRef(null);

  useEffect(() => {
    if (credentials) credsRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [credentials]);

  const supplierSite = String(process.env.NEXT_PUBLIC_SUPPLIER_SITE_URL || window.location.origin).replace(/\/+$/, "");
  const portalUrl = `${supplierSite}/supplier/login`;
  const registerUrl = `${supplierSite}/supplier/register`;

  const load = async () => {
    try {
      const res = await supplierPortalAdmin.overview();
      setData(res.data);
      setError("");
    } catch (err) {
      setError(err.response?.data?.message || "Could not load the supplier portal accounts.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const run = async (key, fn, message) => {
    setBusy(key);
    setError("");
    setSuccess("");
    try {
      const res = await fn();
      if (message) setSuccess(typeof message === "function" ? message(res) : message);
      await load();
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

  const pending = data.registrations.filter((r) => r.status === "pending");
  const history = data.registrations.filter((r) => r.status !== "pending");
  const withoutLogin = data.logins.filter((l) => !l.account_id && l.supplier_active !== false);

  const stats = useMemo(() => ({
    total: data.logins.length,
    active: data.logins.filter((l) => l.account_id && l.status === "active").length,
    none: data.logins.filter((l) => !l.account_id).length,
    pending: pending.length,
  }), [data, pending.length]);

  const visible = data.logins.filter((l) => {
    const q = search.trim().toLowerCase();
    const hit = !q || [l.name, l.supplier_email, l.login_email, l.category].filter(Boolean).some((v) => String(v).toLowerCase().includes(q));
    const f = filter === "all" || (filter === "with" ? !!l.account_id : !l.account_id);
    return hit && f;
  });

  const toggleSelfRegistration = () =>
    run("self", () => supplierPortalAdmin.setSelfRegistration(!data.selfRegistration),
      data.selfRegistration ? "Self-registration turned off." : "Self-registration turned on. Share the registration link with suppliers.");

  const createLogin = async (row) => {
    const res = await run(`create-${row.supplier_id}`, () => supplierPortalAdmin.createLogin(row.supplier_id));
    if (res) setCredentials({ ...res.data, name: row.name, reset: false });
  };

  const resetPassword = async (row) => {
    const ok = await dialog.confirm(`${row.name} will get a new temporary password and the old one will stop working.`, {
      title: "Reset password?", confirmText: "Reset password", tone: "warning",
    });
    if (!ok) return;
    const res = await run(`reset-${row.account_id}`, () => supplierPortalAdmin.resetPassword(row.account_id));
    if (res) setCredentials({ ...res.data, name: row.name, reset: true });
  };

  const setEnabled = async (row, enabled) => {
    if (!enabled) {
      const ok = await dialog.confirm(`${row.name} will be signed out and cannot sign in until you enable the login again.`, {
        title: "Disable login?", confirmText: "Disable", tone: "warning",
      });
      if (!ok) return;
    }
    run(`toggle-${row.account_id}`, () => (enabled ? supplierPortalAdmin.enable(row.account_id) : supplierPortalAdmin.disable(row.account_id)),
      `${row.name}: login ${enabled ? "enabled" : "disabled"}.`);
  };

  if (loading) {
    return <div className="md-card"><div className="md-empty"><Loader2 size={20} className="md-spin" /> Loading…</div></div>;
  }

  return (
    <div className="md-wrap spa-wrap">
      {error && <Alert type="error">{error}</Alert>}
      {success && <Alert type="success">{success}</Alert>}

      <div className="md-head">
        <div className="md-title">
          <div className="md-title-icon"><KeyRound size={22} /></div>
          <div>
            <h2>Supplier Portal</h2>
            <p>Supplier logins for quotation requests, messages and deliveries</p>
          </div>
        </div>
      </div>

      <div className="md-stats">
        <div className="md-stat accent-blue"><span className="md-stat-icon"><Building2 size={19} /></span><span><strong>{stats.total}</strong><small>Suppliers</small></span></div>
        <div className="md-stat accent-green"><span className="md-stat-icon"><ShieldCheck size={19} /></span><span><strong>{stats.active}</strong><small>Active logins</small></span></div>
        <div className="md-stat accent-slate"><span className="md-stat-icon"><KeyRound size={19} /></span><span><strong>{stats.none}</strong><small>No login yet</small></span></div>
        <div className="md-stat accent-violet"><span className="md-stat-icon"><Inbox size={19} /></span><span><strong>{stats.pending}</strong><small>Waiting approval</small></span></div>
      </div>

      {credentials && (
        <div className="spa-creds" ref={credsRef}>
          <div className="spa-creds-head">
            <CheckCircle2 size={18} />
            <strong>{credentials.reset ? `New password for ${credentials.name}` : `Login created for ${credentials.name}`}</strong>
            <button type="button" className="md-btn md-btn-ghost spa-small-btn" onClick={() => setCredentials(null)}>Done</button>
          </div>
          <p>
            {credentials.emailed
              ? "These details were emailed to the supplier. You can also give them by phone."
              : "Email is not set up, so give these details to the supplier yourself. This password is shown only once."}
          </p>
          <div className="spa-creds-grid">
            <span>Sign-in page</span><code>{portalUrl}</code>
            <button type="button" className="md-icon-btn" title="Copy" onClick={() => copy(portalUrl, "url")}>{copied === "url" ? <Check size={15} /> : <Copy size={15} />}</button>
            <span>Email</span><code>{credentials.email}</code>
            <button type="button" className="md-icon-btn" title="Copy" onClick={() => copy(credentials.email, "email")}>{copied === "email" ? <Check size={15} /> : <Copy size={15} />}</button>
            <span>Temporary password</span><code className="spa-pass">{credentials.temporary_password}</code>
            <button type="button" className="md-icon-btn" title="Copy" onClick={() => copy(credentials.temporary_password, "pass")}>{copied === "pass" ? <Check size={15} /> : <Copy size={15} />}</button>
          </div>
          <small>The supplier must choose a new password at first sign-in.</small>
        </div>
      )}

      <div className="md-card spa-settings">
        <div className="spa-setting-row">
          <div>
            <strong>Let suppliers register themselves</strong>
            <p>When on, new suppliers can fill the registration form. Every registration waits here for your approval before they can sign in.</p>
          </div>
          <button
            type="button"
            className={`spa-switch ${data.selfRegistration ? "on" : ""}`}
            role="switch"
            aria-checked={data.selfRegistration}
            aria-label="Allow supplier self-registration"
            disabled={busy === "self"}
            onClick={toggleSelfRegistration}
          >
            <span />
          </button>
        </div>
        <div className="spa-links">
          <div className="spa-link">
            <Link2 size={14} /><span>Sign-in link</span><code>{portalUrl}</code>
            <button type="button" className="md-icon-btn" title="Copy" onClick={() => copy(portalUrl, "plink")}>{copied === "plink" ? <Check size={15} /> : <Copy size={15} />}</button>
          </div>
          {data.selfRegistration && (
            <div className="spa-link">
              <UserPlus size={14} /><span>Registration link</span><code>{registerUrl}</code>
              <button type="button" className="md-icon-btn" title="Copy" onClick={() => copy(registerUrl, "rlink")}>{copied === "rlink" ? <Check size={15} /> : <Copy size={15} />}</button>
            </div>
          )}
        </div>
      </div>

      {(pending.length > 0 || data.selfRegistration) && (
        <div className="md-card">
          <div className="spa-section-head">
            <h3><Inbox size={16} /> Registrations waiting for approval {pending.length > 0 && <span className="spa-count">{pending.length}</span>}</h3>
          </div>
          {pending.length === 0 ? (
            <div className="md-empty"><Inbox size={26} color="var(--gray-400)" /><span>No registrations waiting.</span></div>
          ) : (
            <div className="spa-reg-list">
              {pending.map((r) => (
                <RegistrationCard
                  key={r.id}
                  reg={r}
                  categories={categories}
                  suppliers={withoutLogin}
                  open={reviewing === r.id}
                  busy={busy === `reg-${r.id}`}
                  onOpen={() => setReviewing(reviewing === r.id ? null : r.id)}
                  onApprove={(payload) =>
                    run(`reg-${r.id}`, () => supplierPortalAdmin.approve(r.id, payload), `${r.company_name} approved. They can sign in now.`)
                      .then((res) => res && setReviewing(null))}
                  onReject={(reason) =>
                    run(`reg-${r.id}`, () => supplierPortalAdmin.reject(r.id, reason), `${r.company_name} was not approved.`)
                      .then((res) => res && setReviewing(null))}
                />
              ))}
            </div>
          )}
          {history.length > 0 && (
            <div className="spa-history">
              <button type="button" className="spa-history-toggle" onClick={() => setShowHistory((v) => !v)}>
                {showHistory ? <ChevronUp size={15} /> : <ChevronDown size={15} />} Earlier registrations ({history.length})
              </button>
              {showHistory && (
                <div className="md-table-wrap">
                  <table className="md-table">
                    <thead><tr><th>Company</th><th>Email</th><th>Result</th><th>Handled by</th><th>Date</th></tr></thead>
                    <tbody>
                      {history.map((r) => (
                        <tr key={r.id} className="md-row is-active">
                          <td><strong>{r.company_name}</strong>{r.supplier_name && r.supplier_name !== r.company_name && <div className="md-muted">Linked to {r.supplier_name}</div>}</td>
                          <td>{r.email}</td>
                          <td>
                            <span className={`md-status ${r.status === "rejected" ? "gray" : "green"}`}>{r.status === "rejected" ? "Not approved" : "Approved"}</span>
                            {r.rejection_reason && <div className="md-muted">{r.rejection_reason}</div>}
                          </td>
                          <td>{r.reviewed_by_name || "—"}</td>
                          <td>{fmtDate(r.reviewed_at)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      <div className="md-card">
        <div className="md-toolbar">
          <div className="md-search">
            <Search size={15} className="md-input-icon" />
            <input className="md-input" placeholder="Search supplier, email, category…" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <div className="md-chips">
            {[["all", "All"], ["with", "With login"], ["without", "No login"]].map(([k, l]) => (
              <button key={k} type="button" className={`md-chip ${filter === k ? "active" : ""}`} onClick={() => setFilter(k)}>{l}</button>
            ))}
          </div>
        </div>
        {visible.length === 0 ? (
          <div className="md-empty">
            <Building2 size={28} color="var(--gray-400)" />
            <strong>{data.logins.length === 0 ? "No suppliers yet" : "No matches"}</strong>
            {data.logins.length === 0 && <span>Register suppliers in the Suppliers tab first.</span>}
          </div>
        ) : (
          <div className="md-table-wrap">
            <table className="md-table">
              <thead>
                <tr>
                  <th>Supplier</th>
                  <th>Login</th>
                  <th>Last sign-in</th>
                  <th style={{ textAlign: "right" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((row) => {
                  const st = loginState(row);
                  return (
                    <tr key={row.supplier_id} className={`md-row ${row.supplier_active === false ? "is-gray" : "is-active"}`}>
                      <td>
                        <div className="spa-supplier">
                          <strong>{row.name}</strong>
                          <span>{row.login_email || row.supplier_email}</span>
                          <span className="md-muted">{row.category}</span>
                        </div>
                      </td>
                      <td>
                        <span className={`md-status ${st.tone}`}>{st.label}</span>
                        {row.source === "registered" && <div className="md-muted">Self-registered</div>}
                      </td>
                      <td>{row.last_login_at ? fmtDate(row.last_login_at) : <span className="md-muted">Never</span>}</td>
                      <td>
                        <div className="md-actions">
                          {!row.account_id ? (
                            <button
                              type="button"
                              className="md-btn md-btn-primary spa-small-btn"
                              disabled={row.supplier_active === false || busy === `create-${row.supplier_id}`}
                              title={row.supplier_active === false ? "Reactivate the supplier first" : "Create a login"}
                              onClick={() => createLogin(row)}
                            >
                              {busy === `create-${row.supplier_id}` ? <Loader2 size={14} className="md-spin" /> : <KeyRound size={14} />} Create login
                            </button>
                          ) : (
                            <>
                              <button type="button" className="md-icon-btn edit" title="Reset password" disabled={!!busy} onClick={() => resetPassword(row)}>
                                <RotateCcw size={15} />
                              </button>
                              {row.status === "disabled" ? (
                                <button type="button" className="md-icon-btn ok" title="Enable login" disabled={!!busy} onClick={() => setEnabled(row, true)}>
                                  <CheckCircle2 size={15} />
                                </button>
                              ) : (
                                <button type="button" className="md-icon-btn warn" title="Disable login" disabled={!!busy} onClick={() => setEnabled(row, false)}>
                                  <Ban size={15} />
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

function RegistrationCard({ reg, categories, suppliers, open, busy, onOpen, onApprove, onReject }) {
  const match = suppliers.find((s) => (s.supplier_email || "").toLowerCase() === reg.email.toLowerCase())
    || suppliers.find((s) => (s.name || "").toLowerCase() === (reg.company_name || "").toLowerCase());
  const [mode, setMode] = useState(match ? "link" : "new");
  const [category, setCategory] = useState(categories.includes(reg.category) ? reg.category : "");
  const [supplierId, setSupplierId] = useState(match ? String(match.supplier_id) : "");
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");

  return (
    <div className={`spa-reg ${open ? "open" : ""}`}>
      <div className="spa-reg-main">
        <div className="spa-reg-info">
          <strong>{reg.company_name}</strong>
          <div className="spa-reg-meta">
            <span><Building2 size={12} /> {reg.category}</span>
            <span><User size={12} /> {reg.contact_person || "—"}</span>
            <span><Mail size={12} /> {reg.email}</span>
            <span><Phone size={12} /> {reg.mobile_no || "—"}</span>
            {reg.business_reg_no && <span><Hash size={12} /> {reg.business_reg_no}</span>}
            {reg.address && <span><MapPin size={12} /> {reg.address}</span>}
            <span><Clock size={12} /> {fmtDate(reg.created_at)}</span>
          </div>
          {match && <div className="spa-match">Looks like the existing supplier <strong>{match.name}</strong></div>}
        </div>
        <button type="button" className="md-btn md-btn-primary spa-small-btn" onClick={onOpen}>
          {open ? "Close" : "Review"}
        </button>
      </div>

      {open && (
        <div className="spa-review">
          {!rejecting ? (
            <>
              <div className="md-choice-row">
                <button type="button" className={`md-choice md-t-green ${mode === "new" ? "on" : ""}`} onClick={() => setMode("new")}>
                  <span className="md-choice-radio">{mode === "new" && <CheckCircle2 size={16} />}</span>
                  <span><strong>Add as a new supplier</strong><small>Creates the supplier in the directory with these details</small></span>
                </button>
                <button type="button" className={`md-choice md-t-amber ${mode === "link" ? "on" : ""}`} onClick={() => setMode("link")} disabled={suppliers.length === 0}>
                  <span className="md-choice-radio">{mode === "link" && <CheckCircle2 size={16} />}</span>
                  <span><strong>Link to an existing supplier</strong><small>{suppliers.length ? "The company is already in the directory" : "Every supplier already has a login"}</small></span>
                </button>
              </div>
              <div className="spa-review-field">
                {mode === "new" ? (
                  <label>
                    Supplier category
                    <select className="md-select" value={category} onChange={(e) => setCategory(e.target.value)}>
                      <option value="">Select category…</option>
                      {categories.map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </label>
                ) : (
                  <label>
                    Existing supplier
                    <select className="md-select" value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
                      <option value="">Select supplier…</option>
                      {suppliers.map((s) => <option key={s.supplier_id} value={s.supplier_id}>{s.name} — {s.supplier_email}</option>)}
                    </select>
                  </label>
                )}
              </div>
              <div className="spa-review-actions">
                <button type="button" className="md-btn md-btn-ghost spa-danger" onClick={() => setRejecting(true)} disabled={busy}>
                  <XCircle size={15} /> Don't approve
                </button>
                <button
                  type="button"
                  className="md-btn md-btn-primary"
                  disabled={busy || (mode === "new" ? !category : !supplierId)}
                  onClick={() => onApprove(mode === "new" ? { mode, category } : { mode, supplier_id: Number(supplierId) })}
                >
                  {busy ? <Loader2 size={15} className="md-spin" /> : <CheckCircle2 size={15} />} Approve
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="spa-review-field">
                <label>
                  Reason (sent to the supplier)
                  <textarea className="md-input no-icon spa-textarea" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Business registration could not be verified" />
                </label>
              </div>
              <div className="spa-review-actions">
                <button type="button" className="md-btn md-btn-ghost" onClick={() => setRejecting(false)} disabled={busy}>Back</button>
                <button type="button" className="md-btn md-btn-primary spa-danger-solid" disabled={busy || !reason.trim()} onClick={() => onReject(reason.trim())}>
                  {busy ? <Loader2 size={15} className="md-spin" /> : <XCircle size={15} />} Don't approve
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
