import { useState, useEffect } from "react";
import { adminEndpoints } from "../api/adminEndpoints";

export default function AdminAuditLog() {
  const [log,     setLog]     = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => { fetch_(); }, []);

  const fetch_ = async () => {
    setLoading(true);
    try { const r = await adminEndpoints.getAuditLog(200); setLog(r.data.log || []); }
    finally { setLoading(false); }
  };

  const actionColor = (a) => {
    if (a.includes("APPROVE") || a.includes("ACTIVATE")) return "adm-green";
    if (a.includes("REJECT")  || a.includes("DEACTIVATE")) return "adm-red";
    if (a.includes("CREATE"))  return "adm-blue";
    if (a.includes("DELETE"))  return "adm-red";
    return "adm-gray";
  };

  return (
    <div className="adm-card">
      <div className="adm-panel-header">
        <h3>Audit Log ({log.length})</h3>
        <button className="adm-btn adm-btn-gray adm-btn-sm" onClick={fetch_}>↻ Refresh</button>
      </div>
      {loading ? <div className="adm-empty">Loading...</div> : log.length === 0 ? <div className="adm-empty">No audit entries</div> : (
        <table className="adm-table">
          <thead><tr><th>WHEN</th><th>ADMIN</th><th>ACTION</th><th>TARGET</th><th>DETAILS</th></tr></thead>
          <tbody>
            {log.map((l) => (
              <tr key={l.id}>
                <td style={{ fontSize: 12, color: "#888", whiteSpace: "nowrap" }}>{new Date(l.created_at).toLocaleString()}</td>
                <td>{l.admin_name || "—"}<br /><span style={{ fontSize: 11, color: "#bbb" }}>{l.admin_email}</span></td>
                <td><span className={`adm-badge-tag ${actionColor(l.action)}`}>{l.action.replace(/_/g, " ")}</span></td>
                <td style={{ fontSize: 12, color: "#888" }}>{l.target_type ? `${l.target_type} #${l.target_id}` : "—"}</td>
                <td style={{ fontSize: 12, color: "#888", maxWidth: 200 }}>
                  {l.details && Object.keys(l.details).length > 0 ? JSON.stringify(l.details) : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
