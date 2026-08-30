import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import api from "../api/client";
import Alert from "../components/Alert";

const DECISION_OPTIONS = [
  { value: "APPROVED", label: "Approve", icon: "✓", color: "#059669", bg: "linear-gradient(135deg,#ecfdf5,#d1fae5)", border: "#6ee7b7", activeText: "#fff", activeGrad: "linear-gradient(135deg,#059669,#047857)" },
  { value: "REJECTED", label: "Reject", icon: "✕", color: "#dc2626", bg: "linear-gradient(135deg,#fef2f2,#fee2e2)", border: "#fca5a5", activeText: "#fff", activeGrad: "linear-gradient(135deg,#dc2626,#b91c1c)" },
  { value: "CLARIFICATION_REQUESTED", label: "Request Clarification", icon: "?", color: "#d97706", bg: "linear-gradient(135deg,#fffbeb,#fef3c7)", border: "#fcd34d", activeText: "#fff", activeGrad: "linear-gradient(135deg,#d97706,#b45309)" },
  { value: "RECOMMEND_AMENDMENT", label: "Recommend Amendment", icon: "↻", color: "#7c3aed", bg: "linear-gradient(135deg,#faf5ff,#ede9fe)", border: "#c4b5fd", activeText: "#fff", activeGrad: "linear-gradient(135deg,#7c3aed,#6d28d9)" },
];

const styles = {
  page: {
    maxWidth: "860px",
    margin: "0 auto",
    padding: "2.5rem 1.5rem 4rem",
    fontFamily: "'DM Sans', 'Segoe UI', sans-serif",
  },
  header: {
    marginBottom: "2.5rem",
  },
  headerTop: {
    display: "flex",
    alignItems: "center",
    gap: "1rem",
    flexWrap: "wrap",
    marginBottom: "0.5rem",
  },
  title: {
    fontSize: "1.5rem",
    fontWeight: 800,
    color: "#0f172a",
    margin: 0,
    letterSpacing: "-0.5px",
  },
  badge: (isMinor) => ({
    padding: "4px 12px",
    borderRadius: "20px",
    fontSize: "0.7rem",
    fontWeight: 700,
    letterSpacing: "0.8px",
    textTransform: "uppercase",
    background: isMinor ? "linear-gradient(135deg,#dbeafe,#bfdbfe)" : "linear-gradient(135deg,#fef3c7,#fde68a)",
    color: isMinor ? "#1e40af" : "#92400e",
    border: `1px solid ${isMinor ? "#93c5fd" : "#fcd34d"}`,
  }),
  subtitle: {
    color: "#94a3b8",
    fontSize: "0.82rem",
    fontWeight: 500,
    letterSpacing: "0.2px",
  },
  card: {
    background: "#fff",
    border: "1px solid #e2e8f0",
    borderRadius: "16px",
    marginBottom: "1.25rem",
    overflow: "hidden",
    boxShadow: "0 1px 3px rgba(0,0,0,0.04), 0 4px 16px rgba(0,0,0,0.04)",
  },
  cardHeader: {
    padding: "1rem 1.5rem",
    borderBottom: "1px solid #f1f5f9",
    background: "linear-gradient(135deg, #0f172a 0%, #1e3a8a 60%, #1d4ed8 100%)",
    display: "flex",
    alignItems: "center",
    gap: "0.6rem",
  },
  cardHeaderTitle: {
    fontSize: "0.72rem",
    fontWeight: 700,
    color: "#fff",
    textTransform: "uppercase",
    letterSpacing: "1.2px",
    margin: 0,
  },
  cardHeaderDot: {
    width: "6px",
    height: "6px",
    borderRadius: "50%",
    background: "rgba(255,255,255,0.5)",
    flexShrink: 0,
  },
  detailsGrid: {
    display: "grid",
    gridTemplateColumns: "1fr 1fr",
    gap: "0",
    padding: "0.5rem 1.5rem 1rem",
  },
  detailItem: {
    padding: "0.85rem 1rem 0.85rem 0",
    borderBottom: "1px solid #f8fafc",
    display: "flex",
    flexDirection: "column",
    gap: "4px",
  },
  detailLabel: {
    fontSize: "0.68rem",
    fontWeight: 700,
    color: "#94a3b8",
    textTransform: "uppercase",
    letterSpacing: "0.8px",
  },
  detailValue: {
    fontSize: "0.9rem",
    color: "#0f172a",
    fontWeight: 600,
  },
  table: {
    width: "100%",
    borderCollapse: "collapse",
  },
  th: (rightAlign) => ({
    padding: "10px 20px",
    textAlign: rightAlign ? "right" : "left",
    background: "#f8fafc",
    color: "#64748b",
    fontWeight: 700,
    fontSize: "0.7rem",
    textTransform: "uppercase",
    letterSpacing: "0.8px",
    borderBottom: "1px solid #e2e8f0",
    whiteSpace: "nowrap",
  }),
  td: (rightAlign, bold) => ({
    padding: "13px 20px",
    borderBottom: "1px solid #f1f5f9",
    color: bold ? "#0f172a" : "#475569",
    fontSize: "0.875rem",
    fontWeight: bold ? 600 : 400,
    textAlign: rightAlign ? "right" : "left",
  }),
  totalBanner: {
    margin: "0 1.25rem 1.25rem",
    background: "linear-gradient(135deg, #ecfdf5, #d1fae5)",
    border: "1px solid #6ee7b7",
    borderRadius: "10px",
    padding: "14px 18px",
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
  },
  totalLabel: {
    fontSize: "0.82rem",
    fontWeight: 700,
    color: "#065f46",
    textTransform: "uppercase",
    letterSpacing: "0.5px",
  },
  totalValue: {
    fontSize: "1.1rem",
    fontWeight: 800,
    color: "#065f46",
  },
  decisionCard: {
    background: "#fff",
    border: "1px solid #e2e8f0",
    borderRadius: "16px",
    marginBottom: "1.25rem",
    overflow: "hidden",
    boxShadow: "0 1px 3px rgba(0,0,0,0.04), 0 4px 16px rgba(0,0,0,0.04)",
  },
  decisionBody: {
    padding: "1.5rem",
  },
  decisionGrid: {
    display: "flex",
    flexWrap: "wrap",
    gap: "0.5rem",
    marginBottom: "1.5rem",
  },
  decisionBtn: (opt, isSelected) => ({
    padding: "0.5rem 1.2rem",
    borderRadius: "20px",
    border: `1.5px solid ${opt.border}`,
    background: isSelected ? opt.activeGrad : opt.bg,
    color: isSelected ? "#fff" : opt.color,
    fontWeight: 700,
    cursor: "pointer",
    fontSize: "0.8rem",
    transition: "all 0.18s cubic-bezier(0.4,0,0.2,1)",
    display: "flex",
    alignItems: "center",
    gap: "0.45rem",
    letterSpacing: "0.2px",
    boxShadow: isSelected ? `0 3px 12px ${opt.color}55` : `0 1px 4px ${opt.color}22`,
    whiteSpace: "nowrap",
    transform: isSelected ? "translateY(-1px)" : "none",
  }),
  decisionIcon: (opt, isSelected) => ({
    width: "17px",
    height: "17px",
    borderRadius: "50%",
    background: isSelected ? "rgba(255,255,255,0.25)" : `${opt.color}22`,
    border: `1.5px solid ${isSelected ? "rgba(255,255,255,0.5)" : opt.color}`,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: "0.62rem",
    fontWeight: 800,
    color: isSelected ? "#fff" : opt.color,
    flexShrink: 0,
  }),
  textareaLabel: {
    display: "block",
    fontSize: "0.72rem",
    fontWeight: 700,
    color: "#64748b",
    textTransform: "uppercase",
    letterSpacing: "0.8px",
    marginBottom: "0.6rem",
  },
  textarea: {
    width: "100%",
    padding: "0.85rem 1rem",
    borderRadius: "10px",
    border: "1.5px solid #e2e8f0",
    fontSize: "0.875rem",
    color: "#334155",
    resize: "vertical",
    boxSizing: "border-box",
    outline: "none",
    fontFamily: "inherit",
    lineHeight: 1.7,
    background: "#fafafa",
    transition: "border-color 0.15s, background 0.15s",
  },
  submitBtn: (canSubmit) => ({
    marginTop: "1.25rem",
    padding: "0.8rem 2.25rem",
    borderRadius: "10px",
    border: "none",
    background: canSubmit ? "linear-gradient(135deg, #0f172a, #1e3a8a)" : "#e2e8f0",
    color: canSubmit ? "#fff" : "#94a3b8",
    fontWeight: 700,
    cursor: canSubmit ? "pointer" : "not-allowed",
    fontSize: "0.875rem",
    letterSpacing: "0.3px",
    transition: "all 0.2s",
    boxShadow: canSubmit ? "0 4px 14px rgba(15,23,42,0.25)" : "none",
  }),
  decisionRecorded: {
    background: "linear-gradient(135deg, #ecfdf5, #d1fae5)",
    border: "1px solid #6ee7b7",
    borderRadius: "12px",
    padding: "1rem 1.5rem",
    display: "flex",
    alignItems: "center",
    gap: "0.75rem",
  },
  dot: {
    width: "9px",
    height: "9px",
    borderRadius: "50%",
    background: "#16a34a",
    flexShrink: 0,
    boxShadow: "0 0 0 3px #bbf7d0",
  },
  loadingWrap: {
    display: "flex",
    justifyContent: "center",
    alignItems: "center",
    height: "60vh",
    flexDirection: "column",
    gap: "1rem",
    color: "#94a3b8",
  },
};

export default function CommitteeApprovalPage({ user }) {
  const { approvalId } = useParams();
  const navigate = useNavigate();

  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [decision, setDecision] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [hoverRow, setHoverRow] = useState(null);

  useEffect(() => { loadDetail(); }, [approvalId]);

  const loadDetail = async () => {
    setLoading(true);
    try {
      const res = await api.get(`/committee-reports/approvals/${approvalId}`);
      setDetail(res.data.data);
    } catch {
      setError("Failed to load committee report");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async () => {
    if (!decision) return;
    if ((decision === "REJECTED" || decision === "CLARIFICATION_REQUESTED" || decision === "RECOMMEND_AMENDMENT") && !notes.trim()) {
      setError("Please provide notes for this decision");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      await api.post(`/committee-reports/approvals/${approvalId}/decision`, { decision, notes });
      setSuccessMsg("Decision submitted successfully");
      setTimeout(() => navigate("/dashboard"), 2000);
    } catch (err) {
      setError(err.response?.data?.message || "Failed to submit decision");
    } finally {
      setSubmitting(false);
    }
  };

  const formatDate = (d) => {
    if (!d) return "—";
    return new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
  };

  if (loading) {
    return (
      <div style={styles.loadingWrap}>
        <div className="loading-spinner" />
        <p style={{ fontSize: "0.85rem", margin: 0 }}>Loading report...</p>
      </div>
    );
  }

  if (!detail) {
    return (
      <div style={{ padding: "2rem" }}>
        <Alert type="error">Committee report not found.</Alert>
      </div>
    );
  }

  const rd = detail.reportData || {};
  const isPending = detail.status === "PENDING";
  const isMinor = detail.committeeType !== "MAJOR";

  return (
    <div style={styles.page}>
      {error && <Alert type="error" onClose={() => setError("")}>{error}</Alert>}
      {successMsg && <Alert type="success">{successMsg}</Alert>}

      {/* Page Header */}
      <div style={styles.header}>
        <div style={styles.headerTop}>
          <h1 style={styles.title}>Committee Report — {detail.jobNumber}</h1>
          <span style={styles.badge(isMinor)}>{detail.committeeType} Committee</span>
        </div>
        <div style={styles.subtitle}>
          {detail.procurementMethod}&nbsp;&nbsp;·&nbsp;&nbsp;Generated {formatDate(detail.generatedAt)}
        </div>
      </div>

      {/* Report Details */}
      <div style={styles.card}>
        <div style={styles.cardHeader}>
          <div style={styles.cardHeaderDot} />
          <h2 style={styles.cardHeaderTitle}>Report Details</h2>
        </div>
        <div style={styles.detailsGrid}>
          {[
            ["Requester", rd.requesterName || "—"],
            ["Email", rd.requesterEmail || "—"],
            ["TEC Decision", rd.status || "—"],
            ["Decided By", rd.decidedBy || "—"],
            ["Decision Notes", rd.decisionNotes || "—"],
            ["Decided At", formatDate(rd.decidedAt)],
          ].map(([label, value], i) => (
            <div key={i} style={styles.detailItem}>
              <span style={styles.detailLabel}>{label}</span>
              <span style={styles.detailValue}>{value}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Recommended Suppliers */}
      {rd.recommendedSuppliers?.length > 0 && (
        <div style={styles.card}>
          <div style={styles.cardHeader}>
            <div style={styles.cardHeaderDot} />
            <h2 style={styles.cardHeaderTitle}>Recommended Suppliers</h2>
          </div>
          <table style={styles.table}>
            <thead>
              <tr>
                {["Supplier", "Item", "Qty", "Unit Price", "Total"].map((h, i) => (
                  <th key={i} style={styles.th(i >= 2)}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rd.recommendedSuppliers.map((s, i) => (
                <tr key={i}
                  onMouseEnter={() => setHoverRow(`rec-${i}`)}
                  onMouseLeave={() => setHoverRow(null)}
                  style={{ background: hoverRow === `rec-${i}` ? "#f8fafc" : "transparent", transition: "background 0.12s" }}>
                  <td style={styles.td(false, false)}>{s.supplierName}</td>
                  <td style={styles.td(false, false)}>{s.itemName}</td>
                  <td style={styles.td(true, false)}>{s.quantity}</td>
                  <td style={styles.td(true, false)}>Rs. {parseFloat(s.unitPrice).toFixed(2)}</td>
                  <td style={styles.td(true, true)}>Rs. {parseFloat(s.totalPrice).toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Supplier Totals */}
      {rd.supplierTotals?.length > 0 && (
        <div style={styles.card}>
          <div style={styles.cardHeader}>
            <div style={styles.cardHeaderDot} />
            <h2 style={styles.cardHeaderTitle}>Total Per Supplier</h2>
          </div>
          <table style={styles.table}>
            <thead>
              <tr>
                <th style={styles.th(false)}>Supplier</th>
                <th style={styles.th(true)}>Total Amount</th>
              </tr>
            </thead>
            <tbody>
              {rd.supplierTotals.map((s, i) => (
                <tr key={i}
                  onMouseEnter={() => setHoverRow(`tot-${i}`)}
                  onMouseLeave={() => setHoverRow(null)}
                  style={{ background: hoverRow === `tot-${i}` ? "#f8fafc" : "transparent", transition: "background 0.12s" }}>
                  <td style={styles.td(false, false)}>{s.supplierName}</td>
                  <td style={styles.td(true, true)}>Rs. {parseFloat(s.total).toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div style={styles.totalBanner}>
            <span style={styles.totalLabel}>Total Amount of Job</span>
            <span style={styles.totalValue}>Rs. {parseFloat(rd.totalAmountJob || 0).toFixed(2)}</span>
          </div>
        </div>
      )}

      {/* Rejected Suppliers */}
      {rd.rejectedSuppliers?.length > 0 && (
        <div style={styles.card}>
          <div style={{ ...styles.cardHeader, background: "linear-gradient(135deg, #7f1d1d, #dc2626)" }}>
            <div style={styles.cardHeaderDot} />
            <h2 style={styles.cardHeaderTitle}>Rejected Suppliers</h2>
          </div>
          <table style={styles.table}>
            <thead>
              <tr>
                {["Supplier", "Item", "Status", "Remarks"].map((h, i) => (
                  <th key={i} style={styles.th(false)}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rd.rejectedSuppliers.map((s, i) => (
                <tr key={i}
                  onMouseEnter={() => setHoverRow(`rej-${i}`)}
                  onMouseLeave={() => setHoverRow(null)}
                  style={{ background: hoverRow === `rej-${i}` ? "#fff5f5" : "transparent", transition: "background 0.12s" }}>
                  <td style={styles.td(false, false)}>{s.supplierName}</td>
                  <td style={styles.td(false, false)}>{s.itemName}</td>
                  <td style={styles.td(false, false)}>{s.status}</td>
                  <td style={styles.td(false, false)}>{s.remarks}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Decision Panel */}
      {isPending ? (
        <div style={styles.decisionCard}>
          <div style={styles.cardHeader}>
            <div style={styles.cardHeaderDot} />
            <h2 style={styles.cardHeaderTitle}>Your Decision</h2>
          </div>
          <div style={styles.decisionBody}>
            <div style={styles.decisionGrid}>
              {DECISION_OPTIONS.map((opt) => {
                const isSelected = decision === opt.value;
                return (
                  <button
                    key={opt.value}
                    onClick={() => setDecision(opt.value)}
                    style={styles.decisionBtn(opt, isSelected)}
                  >
                    <span style={styles.decisionIcon(opt, isSelected)}>{opt.icon}</span>
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <div>
              <label style={styles.textareaLabel}>
                Notes / Remarks{" "}
                {decision !== "APPROVED" && <span style={{ color: "#ef4444" }}>*</span>}
              </label>
              <textarea
                rows={4}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Enter your decision notes or conditions..."
                style={styles.textarea}
                onFocus={e => { e.target.style.borderColor = "#6366f1"; e.target.style.background = "#fff"; }}
                onBlur={e => { e.target.style.borderColor = "#e2e8f0"; e.target.style.background = "#fafafa"; }}
              />
            </div>

            <button
              onClick={handleSubmit}
              disabled={!decision || submitting}
              style={styles.submitBtn(!!decision && !submitting)}
            >
              {submitting ? "Submitting…" : "Submit Decision"}
            </button>
          </div>
        </div>
      ) : (
        <div style={styles.decisionRecorded}>
          <span style={styles.dot} />
          <span style={{ fontWeight: 700, color: "#15803d", fontSize: "0.9rem" }}>
            Decision recorded: {detail.status.replace(/_/g, " ")}
          </span>
        </div>
      )}
    </div>
  );
}