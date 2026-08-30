import { useState, useEffect } from "react";
import Card from "../components/Card";
import Button from "../components/Button";
import Alert from "../components/Alert";
import { mppEndpoints } from "../api/mppEndpoints";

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
    if (!window.confirm("Are you sure you want to change the MPP allocation? This affects the whole year's budget tracking.")) return;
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
    <div style={{ maxWidth: 560, width: "100%", margin: "2rem auto 0", boxSizing: "border-box", padding: "0 1rem" }}>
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
          <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderBottom: "1px solid #eee" }}>
            <span style={{ color: "#666" }}>Total Allocation</span>
            <strong>Rs. {(status?.total || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</strong>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderBottom: "1px solid #eee" }}>
            <span style={{ color: "#666" }}>Spent (Approved MPP Requests)</span>
            <strong>Rs. {(status?.spent || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</strong>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 0" }}>
            <span style={{ color: "#666" }}>Remaining</span>
            <strong style={{ color: remaining < 0 ? "#c0392b" : "#1b7a3d" }}>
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
          <label style={{ display: "block", marginBottom: 8, color: "#666", fontSize: 13 }}>Amount (Rs.)</label>
          <input
            type="number"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="e.g. 5000000"
            style={{ width: "100%", padding: "10px 12px", borderRadius: 6, border: "1px solid #ccc", marginBottom: 14, fontSize: 14, boxSizing: "border-box" }}
          />
          <Button variant="primary" onClick={handleSave}>Save Allocation</Button>
        </div>
      </div>
    </div>
  );
}