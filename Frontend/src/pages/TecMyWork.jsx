import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { getTecNotifications } from "../api/tecBoardEndpoints";

const getStatusBadge = (status) => {
  const map = {
    PENDING: { label: "Pending", cls: "tmw-badge-pending" },
    APPROVED: { label: "Approved", cls: "tmw-badge-approved" },
    REJECTED: { label: "Rejected", cls: "tmw-badge-rejected" },
    CLARIFICATION_REQUESTED: { label: "Clarification", cls: "tmw-badge-clarify" },
  };
  return map[status] || { label: status, cls: "tmw-badge-pending" };
};

const formatDate = (d) => {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("en-GB", {
    day: "2-digit", month: "short", year: "numeric",
  });
};

const badgeStyle = (cls) => {
  const base = { display: "inline-block", padding: "0.2rem 0.75rem", borderRadius: 999, fontSize: "0.78rem", fontWeight: 600 };
  if (cls === "tmw-badge-pending")  return { ...base, background: "#fef9c3", color: "#854d0e", border: "1px solid #fde047" };
  if (cls === "tmw-badge-approved") return { ...base, background: "#dcfce7", color: "#166534", border: "1px solid #86efac" };
  if (cls === "tmw-badge-rejected") return { ...base, background: "#fee2e2", color: "#991b1b", border: "1px solid #fca5a5" };
  return { ...base, background: "#ede9fe", color: "#6d28d9", border: "1px solid #c4b5fd" };
};

export default function TecMyWork({ user }) {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const navigate = useNavigate();

  useEffect(() => {
    (async () => {
      try {
        const res = await getTecNotifications();
        const data = res.data.data || res.data;
        setNotifications(Array.isArray(data) ? data : []);
      } catch {
        setError("Failed to load schedules");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const handleRowClick = (notif) => {
    navigate(`/tec-board?notifId=${notif.id}&jobId=${notif.jobId}`);
  };

  return (
    <div style={{ maxWidth: 900, margin: "2rem auto", padding: "0 1rem" }}>
      <div style={{
        background: "linear-gradient(135deg, #1e3a5f 0%, #2563eb 100%)",
        borderRadius: "12px 12px 0 0",
        padding: "1.25rem 1.75rem",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
      }}>
        <span style={{ color: "#fff", fontWeight: 700, fontSize: "1.1rem", letterSpacing: "0.05em" }}>
          TEC SCHEDULES
        </span>
        {!loading && (
          <span style={{
            background: "rgba(255,255,255,0.15)",
            border: "1.5px solid rgba(255,255,255,0.3)",
            color: "#fff",
            borderRadius: 999,
            padding: "0.15rem 0.75rem",
            fontSize: "0.8rem",
            fontWeight: 600,
          }}>
            {notifications.length} record{notifications.length !== 1 ? "s" : ""}
          </span>
        )}
      </div>

      <div style={{
        background: "#fff",
        borderRadius: "0 0 12px 12px",
        boxShadow: "0 2px 12px rgba(0,0,0,0.08)",
        overflow: "hidden",
      }}>
        {loading ? (
          <div style={{ padding: "2.5rem", textAlign: "center", color: "#64748b" }}>Loading...</div>
        ) : error ? (
          <div style={{ padding: "2rem", textAlign: "center", color: "#dc2626" }}>{error}</div>
        ) : notifications.length === 0 ? (
          <div style={{ padding: "3rem", textAlign: "center", color: "#94a3b8" }}>
            No schedules assigned to you yet.
          </div>
        ) : (
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ borderBottom: "1px solid #e2e8f0" }}>
                {["JOB NUMBER", "METHOD", "SENT BY", "SENT AT", "STATUS"].map((h) => (
                  <th key={h} style={{
                    padding: "0.85rem 1.25rem",
                    textAlign: "left",
                    fontSize: "0.72rem",
                    fontWeight: 600,
                    letterSpacing: "0.07em",
                    color: "#64748b",
                  }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {notifications.map((n) => {
                const { label, cls } = getStatusBadge(n.status);
                return (
                  <tr
                    key={n.id}
                    onClick={() => handleRowClick(n)}
                    style={{ borderBottom: "1px solid #f1f5f9", cursor: "pointer" }}
                    onMouseEnter={(e) => e.currentTarget.style.background = "#f8fafc"}
                    onMouseLeave={(e) => e.currentTarget.style.background = ""}
                  >
                    <td style={{ padding: "1rem 1.25rem", fontWeight: 700, color: "#1e293b" }}>{n.jobNumber}</td>
                    <td style={{ padding: "1rem 1.25rem", color: "#475569" }}>{n.procurementMethod || "SQ"}</td>
                    <td style={{ padding: "1rem 1.25rem", color: "#475569" }}>{n.sentBy}</td>
                    <td style={{ padding: "1rem 1.25rem", color: "#475569" }}>{formatDate(n.sentAt)}</td>
                    <td style={{ padding: "1rem 1.25rem" }}>
                      <span style={badgeStyle(cls)}>{label}</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}