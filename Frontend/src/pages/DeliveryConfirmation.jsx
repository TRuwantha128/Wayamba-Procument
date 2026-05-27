import { useState, useEffect } from "react";
import { useParams } from "react-router-dom";
import api from "../api/client";
import uniLogo from "../assets/1.jpeg";

const styles = {
  bg: {
    minHeight: "100vh",
    background: "linear-gradient(135deg,#0f172a 0%,#1e3a8a 60%,#1d4ed8 100%)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: "2rem 1rem",
    fontFamily: "'DM Sans','Segoe UI',sans-serif",
  },
  card: {
    background: "#fff",
    borderRadius: "20px",
    boxShadow: "0 20px 60px rgba(0,0,0,0.3)",
    padding: "2.5rem",
    width: "100%",
    maxWidth: "560px",
  },
  logo: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    marginBottom: "1.5rem",
  },
  logoImg: {
    width: "56px",
    height: "56px",
    borderRadius: "50%",
    objectFit: "cover",
    marginBottom: "0.5rem",
  },
  uniName: {
    fontSize: "0.75rem",
    fontWeight: 700,
    color: "#64748b",
    textTransform: "uppercase",
    letterSpacing: "1px",
    textAlign: "center",
  },
  title: {
    fontSize: "1.3rem",
    fontWeight: 800,
    color: "#0f172a",
    marginBottom: "0.25rem",
    textAlign: "center",
  },
  subtitle: {
    fontSize: "0.82rem",
    color: "#94a3b8",
    textAlign: "center",
    marginBottom: "1.75rem",
  },
  infoBox: {
    background: "#f8fafc",
    border: "1px solid #e2e8f0",
    borderRadius: "12px",
    padding: "1rem 1.25rem",
    marginBottom: "1.5rem",
  },
  infoRow: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    padding: "5px 0",
    borderBottom: "1px solid #f1f5f9",
    fontSize: "0.85rem",
  },
  infoLabel: { color: "#64748b", fontWeight: 600 },
  infoValue: { color: "#0f172a", fontWeight: 700, textAlign: "right", maxWidth: "60%" },
  formField: { display: "flex", flexDirection: "column", gap: "6px", marginBottom: "1rem" },
  label: {
    fontSize: "0.72rem",
    fontWeight: 700,
    color: "#64748b",
    textTransform: "uppercase",
    letterSpacing: "0.8px",
  },
  input: {
    padding: "0.75rem 1rem",
    borderRadius: "8px",
    border: "1.5px solid #e2e8f0",
    fontSize: "0.875rem",
    color: "#334155",
    outline: "none",
    fontFamily: "inherit",
    background: "#fafafa",
  },
  textarea: {
    padding: "0.75rem 1rem",
    borderRadius: "8px",
    border: "1.5px solid #e2e8f0",
    fontSize: "0.875rem",
    color: "#334155",
    outline: "none",
    fontFamily: "inherit",
    background: "#fafafa",
    resize: "vertical",
  },
  checkRow: {
    display: "flex",
    alignItems: "center",
    gap: "0.75rem",
    padding: "0.75rem 1rem",
    background: "#f0fdf4",
    border: "1.5px solid #86efac",
    borderRadius: "8px",
    marginBottom: "1.25rem",
    cursor: "pointer",
  },
  checkLabel: { fontSize: "0.875rem", color: "#166534", fontWeight: 600 },
  submitBtn: {
    width: "100%",
    padding: "0.9rem",
    borderRadius: "10px",
    border: "none",
    background: "linear-gradient(135deg,#0f172a,#1e3a8a)",
    color: "#fff",
    fontWeight: 700,
    fontSize: "0.95rem",
    cursor: "pointer",
    letterSpacing: "0.3px",
    boxShadow: "0 4px 14px rgba(15,23,42,0.25)",
  },
  successBox: {
    textAlign: "center",
    padding: "1.5rem 0",
  },
  successIcon: { fontSize: "3rem", marginBottom: "0.75rem" },
  successTitle: { fontSize: "1.2rem", fontWeight: 800, color: "#065f46", marginBottom: "0.5rem" },
  successText: { fontSize: "0.875rem", color: "#334155" },
  errorBox: {
    background: "#fef2f2",
    border: "1px solid #fecaca",
    borderRadius: "10px",
    padding: "0.85rem 1rem",
    color: "#991b1b",
    fontSize: "0.85rem",
    marginBottom: "1rem",
    fontWeight: 600,
  },
  usedBox: {
    textAlign: "center",
    padding: "1.5rem 0",
  },
};

const Logo = () => (
  <div style={styles.logo}>
    <img src={uniLogo} alt="Wayamba University" style={styles.logoImg} />
    <div style={styles.uniName}>Wayamba University of Sri Lanka</div>
  </div>
);

const fmtDate = (v) =>
  v
    ? new Date(v).toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : "—";

export default function DeliveryConfirmation() {
  const { token } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [noteNumber, setNoteNumber] = useState("");

  const [form, setForm] = useState({
    quantityDelivered: "",
    deliveryDate: new Date().toISOString().split("T")[0],
    remarks: "",
    acceptanceConfirmed: false,
    confirmedByName: "",
    confirmedByEmail: "",
  });

  useEffect(() => {
    loadData();
  }, [token]);

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await api.get(`/committee-reports/delivery/confirm/${token}`);
      setData(res.data.data);
    } catch (err) {
      setError(err.response?.data?.message || "Invalid or expired delivery link");
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setForm((prev) => ({ ...prev, [name]: type === "checkbox" ? checked : value }));
  };

  const handleSubmit = async () => {
    if (!form.confirmedByName || !form.confirmedByEmail || !form.quantityDelivered || !form.deliveryDate) {
      setError("Please fill in all required fields");
      return;
    }
    if (!form.acceptanceConfirmed) {
      setError("Please confirm acceptance of delivery");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const res = await api.post(`/committee-reports/delivery/confirm/${token}`, form);
      setNoteNumber(res.data.data.noteNumber);
      setSubmitted(true);
    } catch (err) {
      setError(err.response?.data?.message || "Failed to submit confirmation");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div style={styles.bg}>
        <div style={styles.card}>
          <div style={{ textAlign: "center", color: "#94a3b8", padding: "2rem" }}>
            Loading...
          </div>
        </div>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div style={styles.bg}>
        <div style={styles.card}>
          <Logo />
          <div style={{ textAlign: "center", padding: "1.5rem 0" }}>
            <div style={{ fontSize: "2.5rem", marginBottom: "0.75rem" }}>⚠️</div>
            <div style={{ fontSize: "1rem", fontWeight: 700, color: "#991b1b" }}>
              {error}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (data?.tokenUsed && !submitted) {
    return (
      <div style={styles.bg}>
        <div style={styles.card}>
          <Logo />
          <div style={styles.usedBox}>
            <div style={{ fontSize: "2.5rem", marginBottom: "0.75rem" }}>✅</div>
            <div style={{ fontSize: "1rem", fontWeight: 700, color: "#065f46" }}>
              Delivery already confirmed
            </div>
            <div style={{ fontSize: "0.875rem", color: "#64748b", marginTop: "0.5rem" }}>
              This delivery link has already been used.
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (submitted) {
    return (
      <div style={styles.bg}>
        <div style={styles.card}>
          <Logo />
          <div style={styles.successBox}>
            <div style={styles.successIcon}>✅</div>
            <div style={styles.successTitle}>Delivery Confirmed!</div>
            <div style={styles.successText}>
              Thank you. Delivery for <strong>{data?.poNumber}</strong> has been confirmed.
              <br />
              Delivery Note <strong>{noteNumber}</strong> has been generated and saved.
              <br />
              The supply branch has been notified.
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={styles.bg}>
      <div style={styles.card}>
        <Logo />
        <div style={styles.title}>Delivery Confirmation</div>
        <div style={styles.subtitle}>
          Please confirm receipt of the delivered items
        </div>

        {error && <div style={styles.errorBox}>{error}</div>}

        <div style={styles.infoBox}>
          {[
            ["Job Number", data?.jobNumber],
            ["PO Number", data?.poNumber],
            ["Supplier", data?.supplierName],
            ["Delivery Location", data?.deliveryLocation],
            ["Delivery Deadline", fmtDate(data?.deliveryDeadline)],
          ].map(([label, value]) => (
            <div key={label} style={styles.infoRow}>
              <span style={styles.infoLabel}>{label}</span>
              <span style={styles.infoValue}>{value || "—"}</span>
            </div>
          ))}
        </div>

        {(data?.items || []).length > 0 && (
          <div style={styles.infoBox}>
            <div style={{ fontSize: "0.72rem", fontWeight: 700, color: "#64748b", textTransform: "uppercase", letterSpacing: "0.8px", marginBottom: "0.5rem" }}>
              Items in this Order
            </div>
            {data.items.map((item, i) => (
              <div key={i} style={{ ...styles.infoRow, borderBottom: i < data.items.length - 1 ? "1px solid #f1f5f9" : "none" }}>
                <span style={styles.infoLabel}>{item.itemName}</span>
                <span style={styles.infoValue}>Qty: {item.quantity}</span>
              </div>
            ))}
          </div>
        )}

        <div style={styles.formField}>
          <label style={styles.label}>Your Full Name *</label>
          <input
            name="confirmedByName"
            style={styles.input}
            placeholder="Enter your full name"
            value={form.confirmedByName}
            onChange={handleChange}
          />
        </div>

        <div style={styles.formField}>
          <label style={styles.label}>Your Email *</label>
          <input
            name="confirmedByEmail"
            type="email"
            style={styles.input}
            placeholder="Enter your email"
            value={form.confirmedByEmail}
            onChange={handleChange}
          />
        </div>

        <div style={styles.formField}>
          <label style={styles.label}>Quantity Delivered *</label>
          <input
            name="quantityDelivered"
            type="number"
            min="0"
            style={styles.input}
            placeholder="Enter quantity received"
            value={form.quantityDelivered}
            onChange={handleChange}
          />
        </div>

        <div style={styles.formField}>
          <label style={styles.label}>Delivery Date *</label>
          <input
            name="deliveryDate"
            type="date"
            style={styles.input}
            value={form.deliveryDate}
            onChange={handleChange}
          />
        </div>

        <div style={styles.formField}>
          <label style={styles.label}>Remarks</label>
          <textarea
            name="remarks"
            rows={3}
            style={styles.textarea}
            placeholder="Any notes about the delivery..."
            value={form.remarks}
            onChange={handleChange}
          />
        </div>

        <label style={styles.checkRow}>
          <input
            type="checkbox"
            name="acceptanceConfirmed"
            checked={form.acceptanceConfirmed}
            onChange={handleChange}
            style={{ width: "18px", height: "18px", accentColor: "#15803d" }}
          />
          <span style={styles.checkLabel}>
            I confirm that the items have been received and accepted
          </span>
        </label>

        <button
          style={styles.submitBtn}
          onClick={handleSubmit}
          disabled={submitting}
        >
          {submitting ? "Submitting..." : "Confirm Delivery"}
        </button>
      </div>
    </div>
  );
}