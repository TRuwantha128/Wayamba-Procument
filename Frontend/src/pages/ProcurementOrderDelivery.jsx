import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import api from "../api/client";
import Alert from "../components/Alert";

const styles = {
  page: {
    maxWidth: "1000px",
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
    padding: "0.9rem 1.5rem",
    background: "linear-gradient(135deg, #0f172a 0%, #1e3a8a 60%, #1d4ed8 100%)",
    display: "flex", alignItems: "center",
  },
  cardHeaderTitle: {
    fontSize: "0.72rem", fontWeight: 700,
    color: "#fff", textTransform: "uppercase", letterSpacing: "1.2px", margin: 0,
  },
  table: { width: "100%", borderCollapse: "collapse" },
  th: {
    padding: "11px 16px", textAlign: "left",
    background: "#f8fafc", color: "#64748b",
    fontWeight: 700, fontSize: "0.7rem",
    textTransform: "uppercase", letterSpacing: "0.8px",
    borderBottom: "1px solid #e2e8f0",
  },
  td: {
    padding: "13px 16px", borderBottom: "1px solid #f1f5f9",
    color: "#334155", fontSize: "0.875rem",
  },
  backBtn: {
    padding: "0.6rem 1.25rem", borderRadius: "8px",
    border: "1.5px solid #e2e8f0", background: "#fff",
    color: "#64748b", fontWeight: 700, fontSize: "0.82rem",
    cursor: "pointer", marginBottom: "1.5rem",
  },
  actionBtn: (color) => ({
    padding: "5px 12px", borderRadius: "6px", border: "none",
    background: color === "blue"
      ? "linear-gradient(135deg,#0f172a,#1e3a8a)"
      : color === "green"
      ? "linear-gradient(135deg,#065f46,#059669)"
      : "#e2e8f0",
    color: color === "gray" ? "#64748b" : "#fff",
    fontWeight: 700, fontSize: "0.75rem",
    cursor: "pointer", whiteSpace: "nowrap",
  }),
  emptyBox: {
    padding: "2.5rem", textAlign: "center",
    color: "#94a3b8", fontSize: "0.9rem",
  },
};

const STATUS_BADGE = {
  GENERATED: { bg: "#dbeafe", color: "#1e40af", label: "PO Generated" },
  DELIVERY_LINK_SENT: { bg: "#fef3c7", color: "#92400e", label: "Link Sent" },
  DELIVERED: { bg: "#d1fae5", color: "#065f46", label: "Delivered" },
  ACCEPTED: { bg: "#d1fae5", color: "#065f46", label: "Accepted" },
  PAYMENT_VOUCHER_GENERATED: { bg: "#ede9fe", color: "#5b21b6", label: "Payment Voucher Generated" },
};

const badge = (status) => {
  const s = STATUS_BADGE[status] || { bg: "#f1f5f9", color: "#64748b", label: status };
  return (
    <span style={{
      display: "inline-block", padding: "3px 10px",
      borderRadius: "20px", fontWeight: 700, fontSize: "0.7rem",
      background: s.bg, color: s.color,
    }}>
      {s.label}
    </span>
  );
};

const fmtDate = (v) =>
  v ? new Date(v).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "—";

export default function ProcurementOrderDelivery({ user }) {
  const { jobId } = useParams();
  const navigate = useNavigate();
  const [pos, setPos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [sendingLink, setSendingLink] = useState(null);
  const [downloadingNote, setDownloadingNote] = useState(null);
  const [downloadingPo, setDownloadingPo] = useState(false);
  const [downloadingVoucher, setDownloadingVoucher] = useState(null);

  useEffect(() => { loadPos(); }, [jobId]);

  const loadPos = async () => {
    setLoading(true);
    try {
      const res = await api.get(`/committee-reports/jobs/${jobId}/pos-delivery-status`);
      setPos(res.data.data || []);
    } catch {
      setError("Failed to load purchase orders");
    } finally {
      setLoading(false);
    }
  };

  const handleSendLink = async (poId, poNumber) => {
    setSendingLink(poId);
    setError("");
    try {
      await api.post(`/committee-reports/pos/${poId}/send-delivery-link`);
      setSuccess(`Delivery confirmation link sent for ${poNumber}`);
      loadPos();
    } catch (err) {
      setError(err.response?.data?.message || "Failed to send delivery link");
    } finally {
      setSendingLink(null);
    }
  };
  const handleDownloadVoucher = async (poId, voucherNumber) => {
    setDownloadingVoucher(poId);
    setError("");
    try {
      const res = await api.get(
        `/committee-reports/pos/${poId}/download-payment-voucher`,
        { responseType: "blob" }
      );
      const url = window.URL.createObjectURL(new Blob([res.data], { type: "text/html" }));
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", `payment-voucher-${voucherNumber || poId}.html`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.response?.data?.message || "Failed to download payment voucher");
    } finally {
      setDownloadingVoucher(null);
    }
  };

  const handleDownloadNote = async (poId, noteNumber) => {
    setDownloadingNote(poId);
    setError("");
    try {
      const res = await api.get(
        `/committee-reports/pos/${poId}/download-delivery-note`,
        { responseType: "blob" }
      );
      const url = window.URL.createObjectURL(new Blob([res.data], { type: "text/html" }));
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", `delivery-note-${noteNumber || poId}.html`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.response?.data?.message || "Failed to download delivery note");
    } finally {
      setDownloadingNote(null);
    }
  };
const handleDownloadPo = async () => {
    setDownloadingPo(true);
    setError("");
    try {
      const res = await api.get(
        `/committee-reports/jobs/${jobId}/download-po`,
        { responseType: "blob" }
      );
      const url = window.URL.createObjectURL(new Blob([res.data], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      }));
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", `purchase-orders-${jobId}.xlsx`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.response?.data?.message || "Failed to download purchase order");
    } finally {
      setDownloadingPo(false);
    }
  };
  if (loading) {
    return (
      <div style={{ display: "flex", justifyContent: "center", alignItems: "center", height: "60vh", color: "#94a3b8" }}>
        Loading...
      </div>
    );
  }

  return (
    <div style={styles.page}>
      {error && <Alert type="error" onClose={() => setError("")}>{error}</Alert>}
      {success && <Alert type="success" onClose={() => setSuccess("")}>{success}</Alert>}

      <button style={styles.backBtn} onClick={() => navigate("/procurement-orders")}>
        ← Back
      </button>

      <div style={styles.header}>
        <h1 style={styles.title}>Delivery Management</h1>
        <p style={styles.subtitle}>
          Send delivery confirmation links and download delivery notes
        </p>
        <button
          style={{ ...styles.actionBtn("blue"), marginTop: "0.75rem", padding: "8px 16px" }}
          onClick={handleDownloadPo}
          disabled={downloadingPo}
        >
          {downloadingPo ? "Downloading..." : "⬇ Download PO"}
        </button>
      </div>

      <div style={styles.card}>
        <div style={styles.cardHeader}>
          <h2 style={styles.cardHeaderTitle}>Purchase Orders — Delivery Status</h2>
        </div>

        {pos.length === 0 ? (
          <div style={styles.emptyBox}>
            <div style={{ fontSize: "2rem", marginBottom: "0.5rem" }}>📦</div>
            <p>No purchase orders found for this job</p>
          </div>
        ) : (
          <table style={styles.table}>
            <thead>
              <tr>
                <th style={styles.th}>PO Number</th>
                <th style={styles.th}>Supplier</th>
                <th style={styles.th}>Total Amount</th>
                <th style={styles.th}>Status</th>
                <th style={styles.th}>Confirmed By</th>
                <th style={styles.th}>Delivery Date</th>
                <th style={styles.th}>Delivery Note</th>
                <th style={styles.th}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {pos.map((po) => (
                <tr
                  key={po.poId}
                  onMouseEnter={(e) => (e.currentTarget.style.background = "#f8fafc")}
                  onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
                >
                  <td style={{ ...styles.td, fontWeight: 700, color: "#0f172a" }}>
                    {po.poNumber}
                  </td>
                  <td style={styles.td}>{po.supplierName}</td>
                  <td style={styles.td}>MYR {parseFloat(po.totalAmount).toFixed(2)}</td>
                  <td style={styles.td}>{badge(po.status)}</td>
                  <td style={styles.td}>{po.confirmedByName || "—"}</td>
                  <td style={styles.td}>{fmtDate(po.confirmedDeliveryDate)}</td>
                  <td style={styles.td}>
                    {po.deliveryNoteNumber ? (
                      <span style={{ fontWeight: 700, color: "#065f46" }}>
                        {po.deliveryNoteNumber}
                      </span>
                    ) : "—"}
                  </td>
                  <td style={{ ...styles.td }}>
                    <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                      {/* Send / Resend delivery link */}
                    {(po.status === "GENERATED" || po.status === "DELIVERY_LINK_SENT") && (
  <button
    style={styles.actionBtn("blue")}
    onClick={() => handleSendLink(po.poId, po.poNumber)}
    disabled={sendingLink === po.poId}
  >
    {sendingLink === po.poId ? "Sending..." : "Send Delivery Link"}
  </button>
)}

                      {/* Download delivery note */}
                      {(po.status === "DELIVERED" || po.status === "ACCEPTED") && po.deliveryNoteNumber && (
                        <button
                          style={styles.actionBtn("green")}
                          onClick={() => handleDownloadNote(po.poId, po.deliveryNoteNumber)}
                          disabled={downloadingNote === po.poId}
                        >
                          {downloadingNote === po.poId ? "Downloading..." : "Download Note"}
                        </button>
                      )}
                      {/* Download payment voucher */}
{(po.status === "DELIVERED" || po.status === "ACCEPTED" || po.status === "PAYMENT_VOUCHER_GENERATED") && (                        <button
                          style={styles.actionBtn("blue")}
                          onClick={() => handleDownloadVoucher(po.poId, po.poNumber)}
                          disabled={downloadingVoucher === po.poId}
                        >
                          {downloadingVoucher === po.poId ? "Downloading..." : "Download Voucher"}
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
    </div>
  );
}
