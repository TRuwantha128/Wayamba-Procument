import { useState, useEffect } from "react";
import { useParams } from "@/client/router";
import api from "../api/client";
import { universityLogo as uniLogo } from "../assets";

const styles = {
  bg: {
    minHeight: "100vh",
    background: "var(--navy-800)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: "2rem 1rem",
    fontFamily: "'DM Sans','Segoe UI',sans-serif",
  },
  card: {
    background: "var(--white)",
    borderRadius: "var(--radius-pill)",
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
    fontSize: "var(--fs-xs)",
    fontWeight: 700,
    color: "var(--gray-500)",
    textTransform: "uppercase",
    letterSpacing: "1px",
    textAlign: "center",
  },
  title: {
    fontSize: "var(--fs-xl)",
    fontWeight: 800,
    color: "var(--gray-900)",
    marginBottom: "0.25rem",
    textAlign: "center",
  },
  subtitle: {
    fontSize: "var(--fs-sm)",
    color: "var(--gray-400)",
    textAlign: "center",
    marginBottom: "1.75rem",
  },
  infoBox: {
    background: "var(--gray-50)",
    border: "1px solid var(--gray-200)",
    borderRadius: "var(--radius-lg)",
    padding: "1rem 1.25rem",
    marginBottom: "1.5rem",
  },
  infoRow: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    padding: "5px 0",
    borderBottom: "1px solid var(--gray-100)",
    fontSize: "var(--fs-sm)",
  },
  infoLabel: { color: "var(--gray-500)", fontWeight: 600 },
  infoValue: { color: "var(--gray-900)", fontWeight: 700, textAlign: "right", maxWidth: "60%" },
  formField: { display: "flex", flexDirection: "column", gap: "6px", marginBottom: "1rem" },
  label: {
    fontSize: "var(--fs-xs)",
    fontWeight: 700,
    color: "var(--gray-500)",
    textTransform: "uppercase",
    letterSpacing: "0.8px",
  },
  input: {
    padding: "0.75rem 1rem",
    borderRadius: "var(--radius-md)",
    border: "1.5px solid var(--gray-200)",
    fontSize: "var(--fs-base)",
    color: "var(--gray-700)",
    outline: "none",
    fontFamily: "inherit",
    background: "var(--gray-50)",
  },
  textarea: {
    padding: "0.75rem 1rem",
    borderRadius: "var(--radius-md)",
    border: "1.5px solid var(--gray-200)",
    fontSize: "var(--fs-base)",
    color: "var(--gray-700)",
    outline: "none",
    fontFamily: "inherit",
    background: "var(--gray-50)",
    resize: "vertical",
  },
  checkRow: {
    display: "flex",
    alignItems: "center",
    gap: "0.75rem",
    padding: "0.75rem 1rem",
    background: "var(--success-bg)",
    border: "1.5px solid var(--success-border)",
    borderRadius: "var(--radius-md)",
    marginBottom: "1.25rem",
    cursor: "pointer",
  },
  checkLabel: { fontSize: "var(--fs-base)", color: "var(--success)", fontWeight: 600 },
  submitBtn: {
    width: "100%",
    padding: "0.9rem",
    borderRadius: "var(--radius-md)",
    border: "none",
    background: "var(--navy-800)",
    color: "var(--white)",
    fontWeight: 700,
    fontSize: "var(--fs-base)",
    cursor: "pointer",
    letterSpacing: "0.3px",
    boxShadow: "0 4px 14px rgba(15, 23, 42,0.25)",
  },
  successBox: {
    textAlign: "center",
    padding: "1.5rem 0",
  },
  successIcon: { fontSize: "var(--fs-2xl)", marginBottom: "0.75rem" },
  successTitle: { fontSize: "var(--fs-lg)", fontWeight: 800, color: "var(--success)", marginBottom: "0.5rem" },
  successText: { fontSize: "var(--fs-base)", color: "var(--gray-700)" },
  errorBox: {
    background: "var(--danger-bg)",
    border: "1px solid var(--danger-border)",
    borderRadius: "var(--radius-md)",
    padding: "0.85rem 1rem",
    color: "var(--danger)",
    fontSize: "var(--fs-sm)",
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
          <div style={{ textAlign: "center", color: "var(--gray-400)", padding: "2rem" }}>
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
            <div style={{ fontSize: "var(--fs-2xl)", marginBottom: "0.75rem" }}>⚠️</div>
            <div style={{ fontSize: "var(--fs-md)", fontWeight: 700, color: "var(--danger)" }}>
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
            <div style={{ fontSize: "var(--fs-2xl)", marginBottom: "0.75rem" }}>✅</div>
            <div style={{ fontSize: "var(--fs-md)", fontWeight: 700, color: "var(--success)" }}>
              Delivery already confirmed
            </div>
            <div style={{ fontSize: "var(--fs-base)", color: "var(--gray-500)", marginTop: "0.5rem" }}>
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
            <div style={{ fontSize: "var(--fs-xs)", fontWeight: 700, color: "var(--gray-500)", textTransform: "uppercase", letterSpacing: "0.8px", marginBottom: "0.5rem" }}>
              Items in this Order
            </div>
            {data.items.map((item, i) => (
              <div key={i} style={{ ...styles.infoRow, borderBottom: i < data.items.length - 1 ? "1px solid var(--gray-100)" : "none" }}>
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
            style={{ width: "18px", height: "18px", accentColor: "var(--success)" }}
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