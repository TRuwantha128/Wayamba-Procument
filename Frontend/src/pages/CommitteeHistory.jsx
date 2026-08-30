import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import api from "../api/client";
import Alert from "../components/Alert";
import "./TecBoardDashboard.css";

const getStatusBadge = (status) => {
  switch (status) {
    case "APPROVED": return { label: "Approved", cls: "tec-badge-approved" };
    case "REJECTED": return { label: "Rejected", cls: "tec-badge-rejected" };
    case "CLARIFICATION_REQUESTED": return { label: "Clarification Requested", cls: "tec-badge-clarify" };
    case "RECOMMEND_AMENDMENT": return { label: "Amendment Recommended", cls: "tec-badge-clarify" };
    default: return { label: status || "—", cls: "tec-badge-pending" };
  }
};

export default function CommitteeHistory({ user }) {
  const navigate = useNavigate();
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const committeeType = user?.role === "MAJOR_COMMITTEE_MEMBER" ? "MAJOR" : "MINOR";

  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        const res = await api.get("/committee-reports/history");
        const data = res.data.data || res.data;
        setReports(Array.isArray(data) ? data : []);
      } catch {
        setError("Failed to load committee history");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const formatDate = (d) => {
    if (!d) return "—";
    return new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
  };

  return (
    <div className="tec-page">
      <div className="tec-page-header">
        <div className="tec-header-icon">🗂️</div>
        <div>
          <h1 className="tec-page-title">{committeeType} Committee — History</h1>
          <p className="tec-page-sub">Previously decided committee reports</p>
        </div>
      </div>

      {error && <Alert type="error" onClose={() => setError("")}>{error}</Alert>}

      {loading ? (
        <div className="tec-loading-center">
          <div className="tec-spinner" />
          <span>Loading...</span>
        </div>
      ) : reports.length === 0 ? (
        <div className="tec-select-hint">
          <div className="tec-hint-icon">📭</div>
          <p>No decided committee reports yet</p>
        </div>
      ) : (
        <div className="dashboard-table-card" style={{ marginTop: "1.5rem" }}>
          <div className="dashboard-table-header">
            <h2>COMMITTEE HISTORY</h2>
            <span className="record-count">{reports.length} record{reports.length !== 1 ? "s" : ""}</span>
          </div>
          <table className="table">
            <thead>
              <tr>
                <th>Job Number</th>
                <th>Method</th>
                <th>Total Amount (Rs.)</th>
                <th>Decided At</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {reports.map((rep) => {
                const { label, cls } = getStatusBadge(rep.status);
                return (
                  <tr
                    key={rep.approvalId}
                    style={{ cursor: "pointer" }}
                    onClick={() => navigate(`/committee-approval/${rep.approvalId}`)}
                    className="tec-notif-item"
                  >
                    <td><strong>{rep.jobNumber}</strong></td>
                    <td>{rep.procurementMethod || "—"}</td>
                    <td>{parseFloat(rep.totalAmountJob || 0).toFixed(2)}</td>
                    <td>{formatDate(rep.decidedAt)}</td>
                    <td><span className={`tec-badge ${cls}`}>{label}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}