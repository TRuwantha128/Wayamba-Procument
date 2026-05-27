import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import api from "../api/client";
import Alert from "../components/Alert";

const styles = {
  page: {
    maxWidth: "1100px",
    margin: "0 auto",
    padding: "2.5rem 1.5rem 4rem",
    fontFamily: "'DM Sans','Segoe UI',sans-serif",
  },
  header: { marginBottom: "2rem" },
  title: {
    fontSize: "1.5rem", fontWeight: 800,
    color: "#0f172a", margin: 0, letterSpacing: "-0.5px",
  },
  subtitle: { color: "#94a3b8", fontSize: "0.82rem", marginTop: "4px" },
  card: {
    background: "#fff", border: "1px solid #e2e8f0",
    borderRadius: "16px", overflow: "hidden",
    boxShadow: "0 1px 3px rgba(0,0,0,0.04)",
  },
  table: { width: "100%", borderCollapse: "collapse" },
  th: {
    padding: "11px 18px", textAlign: "left",
    background: "#f8fafc", color: "#64748b",
    fontWeight: 700, fontSize: "0.7rem",
    textTransform: "uppercase", letterSpacing: "0.8px",
    borderBottom: "1px solid #e2e8f0",
  },
  td: {
    padding: "14px 18px", borderBottom: "1px solid #f1f5f9",
    color: "#334155", fontSize: "0.875rem",
  },
  committeeBadge: (type) => ({
    display: "inline-block", padding: "3px 10px",
    borderRadius: "20px", fontWeight: 700, fontSize: "0.7rem",
    background: type === "MAJOR"
      ? "linear-gradient(135deg,#fef3c7,#fde68a)"
      : "linear-gradient(135deg,#dbeafe,#bfdbfe)",
    color: type === "MAJOR" ? "#92400e" : "#1e40af",
    border: `1px solid ${type === "MAJOR" ? "#fcd34d" : "#93c5fd"}`,
  }),
  statusBadge: (status) => {
    const map = {
      COMMITTEE_APPROVED_PENDING_PO: {
        bg: "linear-gradient(135deg,#d1fae5,#a7f3d0)",
        color: "#065f46", border: "1px solid #6ee7b7",
        label: "Committee Approved — Pending PO",
      },
      PO_GENERATED: {
        bg: "linear-gradient(135deg,#dbeafe,#bfdbfe)",
        color: "#1e40af", border: "1px solid #93c5fd",
        label: "PO Generated",
      },
    };
    const s = map[status] || {
      bg: "#f1f5f9", color: "#64748b", border: "1px solid #e2e8f0",
      label: status,
    };
    return {
      display: "inline-block", padding: "3px 10px",
      borderRadius: "20px", fontWeight: 700, fontSize: "0.7rem",
      background: s.bg, color: s.color, border: s.border,
      _label: s.label,
    };
  },
  actionBtn: {
    padding: "6px 14px", borderRadius: "8px", border: "none",
    background: "linear-gradient(135deg,#0f172a,#1e3a8a)",
    color: "#fff", fontWeight: 700, fontSize: "0.75rem",
    cursor: "pointer", letterSpacing: "0.2px",
  },
  deliveryBtn: {
    padding: "6px 14px", borderRadius: "8px", border: "none",
    background: "linear-gradient(135deg,#065f46,#059669)",
    color: "#fff", fontWeight: 700, fontSize: "0.75rem",
    cursor: "pointer", letterSpacing: "0.2px",
  },
  emptyBox: {
    padding: "3rem", textAlign: "center",
    color: "#94a3b8", fontSize: "0.9rem",
  },
};

const STATUS_LABEL = {
  COMMITTEE_APPROVED_PENDING_PO: "Committee Approved — Pending PO",
  PO_GENERATED: "PO Generated",
};

const STATUS_STYLE = {
  COMMITTEE_APPROVED_PENDING_PO: {
    background: "linear-gradient(135deg,#d1fae5,#a7f3d0)",
    color: "#065f46", border: "1px solid #6ee7b7",
  },
  PO_GENERATED: {
    background: "linear-gradient(135deg,#dbeafe,#bfdbfe)",
    color: "#1e40af", border: "1px solid #93c5fd",
  },
};

const fmtDate = (v) =>
  v
    ? new Date(v).toLocaleDateString("en-GB", {
        day: "2-digit", month: "short", year: "numeric",
      })
    : "—";

export default function ProcurementOrders({ user }) {
  const navigate = useNavigate();
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    loadJobs();
  }, []);

  const loadJobs = async () => {
    setLoading(true);
    try {
      const res = await api.get("/committee-reports/approved-for-po");
      setJobs(res.data.data || []);
    } catch {
      setError("Failed to load jobs");
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div
        style={{
          display: "flex", justifyContent: "center",
          alignItems: "center", height: "60vh", color: "#94a3b8",
        }}
      >
        Loading...
      </div>
    );
  }

  return (
    <div style={styles.page}>
      {error && <Alert type="error" onClose={() => setError("")}>{error}</Alert>}

      <div style={styles.header}>
        <h1 style={styles.title}>Procurement Orders</h1>
        <p style={styles.subtitle}>
          Committee-approved jobs — Purchase Order generation and delivery management
        </p>
      </div>

      <div style={styles.card}>
        {jobs.length === 0 ? (
          <div style={styles.emptyBox}>
            <div style={{ fontSize: "2rem", marginBottom: "0.5rem" }}>📋</div>
            <p>No committee-approved jobs found</p>
          </div>
        ) : (
          <table style={styles.table}>
            <thead>
              <tr>
                <th style={styles.th}>Job Number</th>
                <th style={styles.th}>Method</th>
                <th style={styles.th}>Committee</th>
                <th style={styles.th}>Approved By</th>
                <th style={styles.th}>Approved Date</th>
                <th style={styles.th}>Status</th>
                <th style={styles.th}>Action</th>
              </tr>
            </thead>
            <tbody>
              {jobs.map((job) => {
                const statusStyle = STATUS_STYLE[job.status] || {
                  background: "#f1f5f9", color: "#64748b", border: "1px solid #e2e8f0",
                };
                const statusLabel = STATUS_LABEL[job.status] || job.status;

                return (
                  <tr
                    key={job.jobId}
                    style={{ transition: "background 0.12s" }}
                    onMouseEnter={(e) => (e.currentTarget.style.background = "#f8fafc")}
                    onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
                  >
                    <td style={{ ...styles.td, fontWeight: 700, color: "#0f172a" }}>
                      {job.jobNumber}
                    </td>

                    <td style={styles.td}>{job.procurementMethod}</td>

                    <td style={styles.td}>
                      <span style={styles.committeeBadge(job.committeeType)}>
                        {job.committeeType} Committee
                      </span>
                    </td>

                    <td style={styles.td}>{job.decidedBy || "—"}</td>

                    <td style={styles.td}>{fmtDate(job.decidedAt)}</td>

                    <td style={styles.td}>
                      <span
                        style={{
                          display: "inline-block", padding: "3px 10px",
                          borderRadius: "20px", fontWeight: 700, fontSize: "0.7rem",
                          ...statusStyle,
                        }}
                      >
                        {statusLabel}
                      </span>
                    </td>

                    <td style={styles.td}>
                      <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                        {job.status === "COMMITTEE_APPROVED_PENDING_PO" && (
                          <button
                            style={styles.actionBtn}
                            onClick={() => navigate(`/procurement-orders/${job.jobId}`)}
                          >
                            Generate PO
                          </button>
                        )}
                        {job.status === "PO_GENERATED" && (
                          <button
                            style={styles.deliveryBtn}
                            onClick={() =>
                              navigate(`/procurement-orders/${job.jobId}/delivery`)
                            }
                          >
                            View Delivery & Documents
                          </button>
                        )}
                      </div>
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