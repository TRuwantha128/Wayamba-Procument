import { useState, useEffect } from "react";
import { adminEndpoints } from "../api/adminEndpoints";

export default function AdminAccounts() {
  const [accounts,  setAccounts]  = useState([]);
  const [reminders, setReminders] = useState([]);
  const [filter,    setFilter]    = useState("all");
  const [search,    setSearch]    = useState("");
  const [loading,   setLoading]   = useState(false);

  useEffect(() => { fetchAccounts(); fetchReminders(); }, [filter]);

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
      {reminders.length > 0 && (
        <div className="adm-card">
          <div className="adm-panel-header"><h3>⚠️ Approval Reminders ({reminders.length})</h3></div>
          {reminders.map((r) => (
            <div key={r.id} className="adm-reminder-box">
              <span>
                <strong>{r.user_name}</strong> ({r.user_email}) — "{r.message}"
                <span style={{ color: "#bbb", marginLeft: 8 }}>{new Date(r.created_at).toLocaleString()}</span>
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
            {["all","pending","active","inactive","rejected"].map((s) => (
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
                  <td>{badge(a.status)}</td>
                  <td>{new Date(a.created_at).toLocaleDateString()}</td>
                  <td>
                    <div className="adm-actions-row">
                      {a.status === "pending"  && <button className="adm-btn adm-btn-success adm-btn-sm" onClick={() => act(adminEndpoints.approveAccount, a.id)}>Approve</button>}
                      {a.status === "pending"  && <button className="adm-btn adm-btn-danger  adm-btn-sm" onClick={() => act(adminEndpoints.rejectAccount,   a.id)}>Reject</button>}
                      {a.status === "active"   && <button className="adm-btn adm-btn-danger  adm-btn-sm" onClick={() => act(adminEndpoints.deactivateAccount,a.id)}>Deactivate</button>}
                      {(a.status === "inactive" || a.status === "rejected") && <button className="adm-btn adm-btn-success adm-btn-sm" onClick={() => act(adminEndpoints.activateAccount, a.id)}>Activate</button>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}