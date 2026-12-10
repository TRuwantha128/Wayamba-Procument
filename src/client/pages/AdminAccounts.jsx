import { useState, useEffect } from "react";
import { adminEndpoints } from "../api/adminEndpoints";
import { dialog } from "../utils/dialog";
import { KeyRound, Copy, Check, ShieldAlert } from "lucide-react";
import "./AdminPasswordReset.css";

export default function AdminAccounts() {
  const [accounts,  setAccounts]  = useState([]);
  const [reminders, setReminders] = useState([]);
  const [filter,    setFilter]    = useState("all");
  const [search,    setSearch]    = useState("");
  const [loading,   setLoading]   = useState(false);
  const [pwRequests, setPwRequests] = useState([]);
  const [resetResult, setResetResult] = useState(null);
  const [resettingId, setResettingId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [restoringId, setRestoringId] = useState(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => { fetchAccounts(); fetchReminders(); fetchPwRequests(); }, [filter]);

  const fetchPwRequests = async () => {
    try {
      const r = await adminEndpoints.getPasswordRequests();
      setPwRequests(r.data.requests || []);
    } catch {}
  };

  const resetPassword = async (userId, name, email) => {
    const ok = await dialog.confirm(
      `${name} (${email}) will get a temporary password. Their current password stops working, they are signed out everywhere, and they must set a new password at next sign-in.`,
      { title: "Reset password?", tone: "warning", confirmText: "Reset Password" }
    );
    if (!ok) return;
    setResettingId(userId);
    try {
      const r = await adminEndpoints.resetPassword(userId);
      setCopied(false);
      setResetResult({ name: r.data.user.full_name, email: r.data.user.email, password: r.data.temporaryPassword });
      fetchAccounts();
      fetchPwRequests();
    } catch (err) {
      dialog.alert(err.response?.data?.message || "Could not reset the password. Please try again.");
    } finally {
      setResettingId(null);
    }
  };

  const deleteAccount = async (userId, name, email) => {
    const ok = await dialog.confirm(
      `${name} (${email}) will be deactivated and hidden from this list. They will no longer be able to sign in, but you can restore the account from the "Deleted" filter afterward.`,
      { title: "Delete this account?", tone: "danger", confirmText: "Delete Account" }
    );
    if (!ok) return;
    setDeletingId(userId);
    try {
      await adminEndpoints.deleteAccount(userId);
      fetchAccounts();
      fetchReminders();
    } catch (err) {
      dialog.alert(err.response?.data?.message || "Could not delete the account. Please try again.");
    } finally {
      setDeletingId(null);
    }
  };

  const restoreAccount = async (userId) => {
    setRestoringId(userId);
    try {
      await adminEndpoints.restoreAccount(userId);
      fetchAccounts();
      fetchReminders();
    } catch (err) {
      dialog.alert(err.response?.data?.message || "Could not restore the account. Please try again.");
    } finally {
      setRestoringId(null);
    }
  };

  const dismissPwRequest = async (id) => {
    const ok = await dialog.confirm("The request will be removed without resetting the password.", {
      title: "Dismiss request?", tone: "danger", confirmText: "Dismiss",
    });
    if (!ok) return;
    try { await adminEndpoints.dismissPasswordRequest(id); fetchPwRequests(); } catch {}
  };

  const copyPassword = async () => {
    try {
      await navigator.clipboard.writeText(resetResult.password);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const fetchAccounts = async () => {
    setLoading(true);
    try {
      const r = await adminEndpoints.getAccounts(filter !== "all" ? filter : null);
      setAccounts(r.data.accounts || []);
    } finally { setLoading(false); }
  };

  const fetchReminders = async () => {
    try {
      const r = await adminEndpoints.getReminders();
      setReminders(r.data.reminders || []);
    } catch {}
  };

  const act = async (fn, ...args) => {
    try { await fn(...args); fetchAccounts(); fetchReminders(); } catch {}
  };

  const filtered = accounts.filter((a) =>
    (a.full_name || "").toLowerCase().includes(search.toLowerCase()) ||
    (a.email     || "").toLowerCase().includes(search.toLowerCase())
  );

  const badge = (s) => {
    const map = { active: "adm-green", pending: "adm-yellow", inactive: "adm-red", rejected: "adm-gray" };
    return <span className={`adm-badge-tag ${map[s] || "adm-gray"}`}>{s}</span>;
  };

  return (
    <div>
      {pwRequests.length > 0 && (
        <div className="adm-card apr-requests">
          <div className="adm-panel-header">
            <h3><KeyRound size={16} className="apr-h-icon" /> Password Reset Requests ({pwRequests.length})</h3>
          </div>
          {pwRequests.map((r) => (
            <div key={r.id} className="apr-request">
              <div className="apr-request-main">
                <div className="apr-avatar">{(r.user_name || "?").charAt(0).toUpperCase()}</div>
                <div className="apr-request-info">
                  <div className="apr-request-top">
                    <strong>{r.user_name}</strong>
                    <span className="apr-muted">{r.user_email}</span>
                    <span className="adm-badge-tag adm-blue">{r.role}</span>
                  </div>
                  {r.note && <div className="apr-note">“{r.note}”</div>}
                  <div className="apr-muted apr-time">
                    Requested {new Date(r.created_at).toLocaleString()}
                    {r.faculty ? ` · ${r.faculty}` : ""}{r.department ? ` · ${r.department}` : ""}
                  </div>
                </div>
              </div>
              <div className="apr-request-actions">
                <button
                  className="adm-btn adm-btn-primary adm-btn-sm"
                  disabled={resettingId === r.user_id}
                  onClick={() => resetPassword(r.user_id, r.user_name, r.user_email)}
                >
                  {resettingId === r.user_id ? "Resetting..." : "Reset Password"}
                </button>
                <button className="adm-btn adm-btn-gray adm-btn-sm" onClick={() => dismissPwRequest(r.id)}>Dismiss</button>
              </div>
            </div>
          ))}
          <p className="apr-hint">
            <ShieldAlert size={14} /> Confirm the person's identity (phone call or in person) before resetting.
          </p>
        </div>
      )}

      {reminders.length > 0 && (
        <div className="adm-card">
          <div className="adm-panel-header"><h3>⚠️ Approval Reminders ({reminders.length})</h3></div>
          {reminders.map((r) => (
            <div key={r.id} className="adm-reminder-box">
              <span>
                <strong>{r.user_name}</strong> ({r.user_email}) — "{r.message}"
                <span style={{ color: "var(--gray-300)", marginLeft: 8 }}>{new Date(r.created_at).toLocaleString()}</span>
              </span>
              <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
                <button className="adm-btn adm-btn-success adm-btn-sm" onClick={() => act(adminEndpoints.approveAccount, r.user_id)}>Approve</button>
                <button className="adm-btn adm-btn-gray    adm-btn-sm" onClick={() => act(adminEndpoints.dismissReminder, r.id)}>Dismiss</button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="adm-card">
        <div className="adm-panel-header"><h3>User Accounts</h3></div>
        <div className="adm-search-row">
          <input className="adm-search-input" placeholder="Search name or email..." value={search} onChange={(e) => setSearch(e.target.value)} />
          <select className="adm-filter-sel" value={filter} onChange={(e) => setFilter(e.target.value)}>
            {["all","pending","active","inactive","rejected","deleted"].map((s) => (
              <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>
            ))}
          </select>
        </div>

        {loading ? <div className="adm-empty">Loading...</div> : filtered.length === 0 ? <div className="adm-empty">No accounts found</div> : (
          <table className="adm-table">
            <thead><tr><th>NAME</th><th>EMAIL</th><th>ROLE</th><th>FACULTY</th><th>STATUS</th><th>REGISTERED</th><th>ACTIONS</th></tr></thead>
            <tbody>
              {filtered.map((a) => (
                <tr key={a.id}>
                  <td><strong>{a.full_name}</strong></td>
                  <td>{a.email}</td>
                  <td><span className="adm-badge-tag adm-blue">{a.role}</span></td>
                  <td>{a.faculty || "—"}</td>
                  <td>
                    {badge(a.status)}
                    {a.must_change_password && <span className="adm-badge-tag adm-yellow apr-temp-tag">Temp password</span>}
                  </td>
                  <td>{new Date(a.created_at).toLocaleDateString()}</td>
                  <td>
                    <div className="adm-actions-row">
                      {a.status === "pending"  && <button className="adm-btn adm-btn-success adm-btn-sm" onClick={() => act(adminEndpoints.approveAccount, a.id)}>Approve</button>}
                      {a.status === "pending"  && <button className="adm-btn adm-btn-danger  adm-btn-sm" onClick={() => act(adminEndpoints.rejectAccount,   a.id)}>Reject</button>}
                      {a.status === "active"   && <button className="adm-btn adm-btn-danger  adm-btn-sm" onClick={() => act(adminEndpoints.deactivateAccount,a.id)}>Deactivate</button>}
                      {(a.status === "inactive" || a.status === "rejected") && <button className="adm-btn adm-btn-success adm-btn-sm" onClick={() => act(adminEndpoints.activateAccount, a.id)}>Activate</button>}
                      {!a.is_admin && (a.status === "active" || a.status === "inactive") && (
                        <button
                          className="adm-btn adm-btn-warning adm-btn-sm"
                          disabled={resettingId === a.id}
                          onClick={() => resetPassword(a.id, a.full_name, a.email)}
                        >
                          {resettingId === a.id ? "Resetting..." : "Reset Password"}
                        </button>
                      )}
                      {!a.is_admin && a.status !== "deleted" && (
                        <button
                          className="adm-btn adm-btn-danger adm-btn-sm"
                          disabled={deletingId === a.id}
                          onClick={() => deleteAccount(a.id, a.full_name, a.email)}
                        >
                          {deletingId === a.id ? "Deleting..." : "Delete"}
                        </button>
                      )}
                      {a.status === "deleted" && (
                        <button
                          className="adm-btn adm-btn-success adm-btn-sm"
                          disabled={restoringId === a.id}
                          onClick={() => restoreAccount(a.id)}
                        >
                          {restoringId === a.id ? "Restoring..." : "Restore"}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {resetResult && (
        <div className="apr-overlay">
          <div className="apr-modal" role="dialog" aria-modal="true" aria-labelledby="apr-title">
            <div className="apr-modal-head">
              <div className="apr-modal-icon"><KeyRound size={26} /></div>
              <h3 id="apr-title">Temporary password created</h3>
              <p>{resetResult.name} · {resetResult.email}</p>
            </div>
            <div className="apr-modal-body">
              <div className="apr-pass-box">
                <code>{resetResult.password}</code>
                <button type="button" className={`apr-copy ${copied ? "done" : ""}`} onClick={copyPassword}>
                  {copied ? <><Check size={15} /> Copied</> : <><Copy size={15} /> Copy</>}
                </button>
              </div>
              <div className="apr-warn">
                <ShieldAlert size={16} />
                <span>This password is shown only once. Copy it now.</span>
              </div>
              <ol className="apr-steps">
                <li>Give it to the user privately — in person or by phone. Don't post it in group chats.</li>
                <li>They sign in with it and must create their own new password right away.</li>
                <li>Their old password and any open sessions no longer work.</li>
              </ol>
              <button type="button" className="apr-done" onClick={() => setResetResult(null)}>Done</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}