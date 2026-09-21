import { useState, useEffect } from "react";
import Card from "../components/Card";
import Button from "../components/Button";
import Alert from "../components/Alert";
import { mppEndpoints } from "../api/mppEndpoints";
import { dialog } from "../utils/dialog";

export default function MppAllocation() {
  const [status, setStatus] = useState(null);
  const [amount, setAmount] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => { load(); }, []);

  const load = async () => {
    try {
      const res = await mppEndpoints.getStatus();
      setStatus(res.data.data);
      setAmount(res.data.data.total || "");
    } catch {
      setError("Failed to load MPP status");
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    if (!(await dialog.confirm("This affects the whole year's budget tracking.", { title: "Change MPP allocation?", tone: "warning", confirmText: "Save changes" }))) return;
    setError(""); setSuccess("");
    try {
      await mppEndpoints.setAllocation(amount);
      setSuccess("MPP allocation updated successfully");
      load();
    } catch (err) {
      setError(err.response?.data?.message || "Failed to update allocation");
    }
  };

  if (loading) return <div className="loading-state"><div className="loading-spinner" />Loading...</div>;

  const remaining = status?.remaining ?? 0;

  return (
    <div className="page-container">
      <div style={{ textAlign: "center", marginBottom: "1.5rem" }}>
        <h1 style={{ margin: 0 }}>MPP Allocation</h1>
      </div>

      {error && <Alert type="error">{error}</Alert>}
      {success && <Alert type="success">{success}</Alert>}
      {remaining < 0 && (
        <Alert type="error">
          MPP allocation is exceeded by Rs. {Math.abs(remaining).toLocaleString(undefined, { minimumFractionDigits: 2 })}. Please review or update the yearly total below.
        </Alert>
      )}

      <div className="dashboard-table-card" style={{ marginBottom: 20 }}>
        <div className="dashboard-table-header">
          <h2>Current Status</h2>
        </div>
        <div style={{ padding: "16px 20px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderBottom: "1px solid var(--gray-100)" }}>
            <span style={{ color: "var(--gray-600)" }}>Total Allocation</span>
            <strong>Rs. {(status?.total || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</strong>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderBottom: "1px solid var(--gray-100)" }}>
            <span style={{ color: "var(--gray-600)" }}>Spent (Approved MPP Requests)</span>
            <strong>Rs. {(status?.spent || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</strong>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 0" }}>
            <span style={{ color: "var(--gray-600)" }}>Remaining</span>
            <strong style={{ color: remaining < 0 ? "var(--danger)" : "var(--success)" }}>
              Rs. {remaining.toLocaleString(undefined, { minimumFractionDigits: 2 })}
            </strong>
          </div>
        </div>
      </div>

      <div className="dashboard-table-card">
        <div className="dashboard-table-header">
          <h2>Set / Update Yearly MPP Total</h2>
        </div>
        <div style={{ padding: "16px 20px" }}>
          <label style={{ display: "block", marginBottom: 8, color: "var(--gray-600)", fontSize: 13 }}>Amount (Rs.)</label>
          <input
            type="number"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="e.g. 5000000"
            style={{ width: "100%", padding: "10px 12px", borderRadius: 6, border: "1px solid var(--gray-300)", marginBottom: 14, fontSize: 14, boxSizing: "border-box" }}
          />
          <Button variant="primary" onClick={handleSave}>Save Allocation</Button>
        </div>
      </div>
    </div>
  );
}