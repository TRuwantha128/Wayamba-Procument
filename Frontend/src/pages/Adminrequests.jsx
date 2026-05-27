// AdminRequests.jsx
import { useState, useEffect } from "react";
import { adminEndpoints } from "../api/adminEndpoints";

export default function AdminRequests() {
  const [requests, setRequests] = useState([]);
  const [search,   setSearch]   = useState("");
  const [loading,  setLoading]  = useState(false);

  useEffect(() => { fetch_(); }, []);

  const fetch_ = async () => {
    setLoading(true);
    try { const r = await adminEndpoints.getAllRequests(); setRequests(r.data.requests || []); }
    finally { setLoading(false); }
  };

  const filtered = requests.filter((r) =>
    (r.title || r.description || "").toLowerCase().includes(search.toLowerCase()) ||
    (r.requester_name || "").toLowerCase().includes(search.toLowerCase())
  );

  const statusColor = (s) => {
    const m = { pending: "adm-yellow", approved: "adm-green", rejected: "adm-red", completed: "adm-blue" };
    return m[s?.toLowerCase()] || "adm-gray";
  };

  return (
    <div className="adm-card">
      <div className="adm-panel-header">
        <h3>All Requests ({requests.length})</h3>
        <button className="adm-btn adm-btn-gray adm-btn-sm" onClick={fetch_}>↻ Refresh</button>
      </div>
      <div className="adm-search-row">
        <input className="adm-search-input" placeholder="Search by title or requester..." value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      {loading ? <div className="adm-empty">Loading...</div> : filtered.length === 0 ? <div className="adm-empty">No requests found</div> : (
        <table className="adm-table">
          <thead><tr><th>ID</th><th>REQUESTER</th><th>FACULTY</th><th>TITLE / DESCRIPTION</th><th>STATUS</th><th>DATE</th></tr></thead>
          <tbody>
            {filtered.map((r) => (
              <tr key={r.id}>
                <td style={{ color: "#888", fontSize: 12 }}>#{r.id}</td>
                <td><strong>{r.requester_name || "—"}</strong></td>
                <td>{r.faculty || "—"}</td>
                <td style={{ maxWidth: 250 }}>{r.title || r.description || "—"}</td>
                <td><span className={`adm-badge-tag ${statusColor(r.status)}`}>{r.status || "—"}</span></td>
                <td>{r.created_at ? new Date(r.created_at).toLocaleDateString() : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
