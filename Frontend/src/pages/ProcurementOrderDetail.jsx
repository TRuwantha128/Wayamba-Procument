import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import api from "../api/client";
import Alert from "../components/Alert";

const styles = {
  page: {
    maxWidth: "900px",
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
    marginBottom: "1.25rem",
  },
  cardHeader: {
    padding: "1rem 1.5rem",
    background: "linear-gradient(135deg, #0f172a 0%, #1e3a8a 60%, #1d4ed8 100%)",
    display: "flex", alignItems: "center", gap: "0.6rem",
  },
  cardHeaderTitle: {
    fontSize: "0.72rem", fontWeight: 700,
    color: "#fff", textTransform: "uppercase", letterSpacing: "1.2px", margin: 0,
  },
  cardBody: { padding: "1.5rem" },
  infoGrid: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" },
  infoItem: { display: "flex", flexDirection: "column", gap: "4px" },
  infoLabel: {
    fontSize: "0.68rem", fontWeight: 700,
    color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.8px",
  },
  infoValue: { fontSize: "0.9rem", color: "#0f172a", fontWeight: 600 },
  table: { width: "100%", borderCollapse: "collapse" },
  th: {
    padding: "10px 16px", textAlign: "left",
    background: "#f8fafc", color: "#64748b",
    fontWeight: 700, fontSize: "0.7rem",
    textTransform: "uppercase", letterSpacing: "0.8px",
    borderBottom: "1px solid #e2e8f0",
  },
  td: {
    padding: "12px 16px", borderBottom: "1px solid #f1f5f9",
    color: "#334155", fontSize: "0.875rem",
  },
  formGrid: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" },
  formField: { display: "flex", flexDirection: "column", gap: "6px" },
  formFieldFull: { display: "flex", flexDirection: "column", gap: "6px", gridColumn: "span 2" },
  label: {
    fontSize: "0.72rem", fontWeight: 700,
    color: "#64748b", textTransform: "uppercase", letterSpacing: "0.8px",
  },
  input: {
    padding: "0.75rem 1rem", borderRadius: "8px",
    border: "1.5px solid #e2e8f0", fontSize: "0.875rem",
    color: "#334155", outline: "none", fontFamily: "inherit",
    background: "#fafafa",
  },
  textarea: {
    padding: "0.75rem 1rem", borderRadius: "8px",
    border: "1.5px solid #e2e8f0", fontSize: "0.875rem",
    color: "#334155", outline: "none", fontFamily: "inherit",
    background: "#fafafa", resize: "vertical",
  },
  generateBtn: {
    padding: "0.85rem 2.5rem", borderRadius: "10px", border: "none",
    background: "linear-gradient(135deg, #0f172a, #1e3a8a)",
    color: "#fff", fontWeight: 700, fontSize: "0.9rem",
    cursor: "pointer", letterSpacing: "0.3px",
    boxShadow: "0 4px 14px rgba(15,23,42,0.25)",
  },
  backBtn: {
    padding: "0.85rem 1.5rem", borderRadius: "10px",
    border: "1.5px solid #e2e8f0", background: "#fff",
    color: "#64748b", fontWeight: 700, fontSize: "0.9rem",
    cursor: "pointer",
  },
  totalBanner: {
    margin: "0 1rem 1rem",
    background: "linear-gradient(135deg, #ecfdf5, #d1fae5)",
    border: "1px solid #6ee7b7", borderRadius: "10px",
    padding: "12px 16px", display: "flex",
    justifyContent: "space-between", alignItems: "center",
  },
  totalLabel: { fontSize: "0.82rem", fontWeight: 700, color: "#065f46" },
  totalValue: { fontSize: "1.1rem", fontWeight: 800, color: "#065f46" },
};

const fmtDate = (v) =>
  v ? new Date(v).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "—";

export default function ProcurementOrderDetail({ user }) {
  const { jobId } = useParams();
  const navigate = useNavigate();

  const [job, setJob] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [generating, setGenerating] = useState(false);

  const [form, setForm] = useState({
    deliveryLocation: "",
    requestingOffice: "",
    deliveryDeadline: "",
    paymentTerms: "",
    notes: "",
  });

  useEffect(() => { loadJob(); }, [jobId]);

  const loadJob = async () => {
    setLoading(true);
    try {
      const res = await api.get(`/committee-reports/jobs/${jobId}`);
      setJob(res.data.data);
    } catch (err) {
      setError(err.response?.data?.message || "Failed to load job details");
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleGenerate = async () => {
    if (!form.deliveryLocation || !form.requestingOffice || !form.deliveryDeadline || !form.paymentTerms) {
      setError("Please fill in all required fields");
      return;
    }
    setGenerating(true);
    setError("");
    try {
      await api.post(`/committee-reports/jobs/${jobId}/generate-po`, form);

      const downloadRes = await api.get(
        `/committee-reports/jobs/${jobId}/download-po`,
        { responseType: "blob" }
      );
      const url = window.URL.createObjectURL(new Blob([downloadRes.data], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      }));
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", `purchase-orders-${job.jobNumber}.xlsx`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);

      setSuccess("Purchase Orders generated and downloaded successfully!");
      setTimeout(() => navigate("/procurement-orders"), 2500);
    } catch (err) {
      setError(err.response?.data?.message || "Failed to generate Purchase Orders");
    } finally {
      setGenerating(false);
    }
  };

  if (loading) {
    return (
      <div style={{ display: "flex", justifyContent: "center", alignItems: "center", height: "60vh", color: "#94a3b8" }}>
        Loading...
      </div>
    );
  }

  if (!job) {
    return (
      <div style={{ padding: "2rem" }}>
        <Alert type="error">Job not found.</Alert>
      </div>
    );
  }

  const rd = job.reportData || {};
  const suppliers = rd.recommendedSuppliers || [];

  return (
    <div style={styles.page}>
      {error && <Alert type="error" onClose={() => setError("")}>{error}</Alert>}
      {success && <Alert type="success">{success}</Alert>}

      <div style={styles.header}>
        <h1 style={styles.title}>Generate Purchase Order</h1>
        <p style={styles.subtitle}>
          {job.jobNumber} — {job.procurementMethod} — {job.committeeType} Committee
        </p>
      </div>

      {/* Job Info */}
      <div style={styles.card}>
        <div style={styles.cardHeader}>
          <h2 style={styles.cardHeaderTitle}>Job Information</h2>
        </div>
        <div style={styles.cardBody}>
          <div style={styles.infoGrid}>
            {[
              ["Job Number", job.jobNumber],
              ["Procurement Method", job.procurementMethod],
              ["Committee", `${job.committeeType} Committee`],
              ["Approved By", job.decidedBy || "—"],
              ["Approved Date", fmtDate(job.decidedAt)],
              ["Requester", rd.requesterName || "—"],
            ].map(([label, value]) => (
              <div key={label} style={styles.infoItem}>
                <span style={styles.infoLabel}>{label}</span>
                <span style={styles.infoValue}>{value}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Recommended Suppliers */}
      {suppliers.length > 0 && (
        <div style={styles.card}>
          <div style={styles.cardHeader}>
            <h2 style={styles.cardHeaderTitle}>Recommended Suppliers & Items</h2>
          </div>
          <table style={styles.table}>
            <thead>
              <tr>
                {["Supplier", "Item", "Qty", "Unit Price", "Total"].map((h, i) => (
                  <th key={i} style={{ ...styles.th, textAlign: i >= 2 ? "right" : "left" }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {suppliers.map((s, i) => (
                <tr key={i}>
                  <td style={styles.td}>{s.supplierName}</td>
                  <td style={styles.td}>{s.itemName}</td>
                  <td style={{ ...styles.td, textAlign: "right" }}>{s.quantity}</td>
                  <td style={{ ...styles.td, textAlign: "right" }}>Rs. {parseFloat(s.unitPrice).toFixed(2)}</td>
                  <td style={{ ...styles.td, textAlign: "right", fontWeight: 700 }}>Rs. {parseFloat(s.totalPrice).toFixed(2)}</td>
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

      {/* PO Details Form */}
      <div style={styles.card}>
        <div style={styles.cardHeader}>
          <h2 style={styles.cardHeaderTitle}>Purchase Order Details</h2>
        </div>
        <div style={styles.cardBody}>
          <div style={styles.formGrid}>
            <div style={styles.formFieldFull}>
              <label style={styles.label}>Delivery Location *</label>
              <input
                name="deliveryLocation"
                style={styles.input}
                placeholder="e.g. Department of Computing and Information Systems, Faculty of Applied Sciences"
                value={form.deliveryLocation}
                onChange={handleChange}
              />
            </div>
            <div style={styles.formField}>
              <label style={styles.label}>Requesting Office / Department *</label>
              <input
                name="requestingOffice"
                style={styles.input}
                placeholder="e.g. Faculty of Applied Sciences"
                value={form.requestingOffice}
                onChange={handleChange}
              />
            </div>
            <div style={styles.formField}>
              <label style={styles.label}>Delivery Deadline *</label>
              <input
                type="date"
                name="deliveryDeadline"
                style={styles.input}
                value={form.deliveryDeadline}
                onChange={handleChange}
              />
            </div>
            <div style={styles.formFieldFull}>
              <label style={styles.label}>Payment Terms *</label>
              <input
                name="paymentTerms"
                style={styles.input}
                placeholder="e.g. 30 days after delivery"
                value={form.paymentTerms}
                onChange={handleChange}
              />
            </div>
            <div style={styles.formFieldFull}>
              <label style={styles.label}>Additional Notes</label>
              <textarea
                name="notes"
                rows={3}
                style={styles.textarea}
                placeholder="Any additional instructions or notes..."
                value={form.notes}
                onChange={handleChange}
              />
            </div>
          </div>

          <div style={{ display: "flex", gap: "1rem", marginTop: "1.5rem" }}>
            <button
              style={styles.generateBtn}
              onClick={handleGenerate}
              disabled={generating}
            >
              {generating ? "Generating..." : "Generate Purchase Order"}
            </button>
            <button style={styles.backBtn} onClick={() => navigate("/procurement-orders")}>
              Back
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}