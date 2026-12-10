  // AdminOverview.jsx
  import { useState, useEffect } from "react";
  import { adminEndpoints } from "../api/adminEndpoints";

  export default function AdminOverview({ setActive }) {
    const [stats, setStats]     = useState({});
    const [pending, setPending] = useState([]);

    useEffect(() => {
      adminEndpoints.getStats().then((r) => setStats(r.data)).catch(() => {});
      adminEndpoints.getAccounts("pending")
        .then((r) => setPending((r.data.accounts || []).slice(0, 5)))
        .catch(() => {});
    }, []);

    const CARDS = [
      { label: "TOTAL USERS",      value: stats.totalUsers    ?? "—", color: "var(--navy-700)" },
      { label: "PENDING APPROVAL", value: stats.pendingUsers  ?? "—", color: "var(--warning-solid)" },
      { label: "TOTAL REQUESTS",   value: stats.totalRequests ?? "—", color: "var(--success)" },
      { label: "FACULTIES",        value: stats.faculties     ?? "—", color: "var(--blue-700)" },
      { label: "ROLES",            value: stats.roles         ?? "—", color: "var(--danger)" },
    ];

    return (
      <div>
        <div className="adm-stats-grid">
          {CARDS.map((c) => (
            <div key={c.label} className="adm-stat-card">
              <div className="adm-stat-label">{c.label}</div>
              <div className="adm-stat-value" style={{ color: c.color }}>{c.value}</div>
            </div>
          ))}
        </div>

        <div className="adm-card">
          <div className="adm-panel-header"><h3>Quick Actions</h3></div>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            {[
              ["👥 User Accounts",    "accounts"],
              ["🏛 Faculties",        "faculties"],
              ["🔑 Roles",            "roles"],
              ["🔀 Workflows",        "workflows"],
              ["📋 All Requests",     "requests"],
            ].map(([label, key]) => (
              <button key={key} className="adm-btn adm-btn-primary" onClick={() => setActive(key)}>
                {label}
              </button>
            ))}
          </div>
        </div>

        {pending.length > 0 && (
          <div className="adm-card">
            <div className="adm-panel-header">
              <h3>⚠️ Pending Approvals ({pending.length})</h3>
              <button className="adm-btn adm-btn-warning adm-btn-sm" onClick={() => setActive("accounts")}>View All</button>
            </div>
            <table className="adm-table">
              <thead><tr><th>NAME</th><th>EMAIL</th><th>ROLE</th><th>FACULTY</th></tr></thead>
              <tbody>
                {pending.map((u) => (
                  <tr key={u.id}>
                    <td>{u.full_name}</td>
                    <td>{u.email}</td>
                    <td><span className="adm-badge-tag adm-blue">{u.role}</span></td>
                    <td>{u.faculty || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  }