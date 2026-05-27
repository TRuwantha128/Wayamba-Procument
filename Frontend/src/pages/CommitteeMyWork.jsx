import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import api from "../api/client";
import Alert from "../components/Alert";
import "./TecBoardDashboard.css";

const getStatusBadge = (status) => {
  switch (status) {
    case "PENDING": return { label: "Pending Review", cls: "tec-badge-pending" };
    case "APPROVED": return { label: "Approved", cls: "tec-badge-approved" };
    case "REJECTED": return { label: "Rejected", cls: "tec-badge-rejected" };
    case "CLARIFICATION_REQUESTED": return { label: "Clarification Needed", cls: "tec-badge-clarify" };
    case "RECOMMEND_AMENDMENT": return { label: "Amendment Recommended", cls: "tec-badge-clarify" };
    default: return { label: status || "—", cls: "tec-badge-pending" };
  }
};

export default function CommitteeMyWork({ user }) {
  const navigate = useNavigate();
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const committeeType =
    user?.role === "MAJOR_COMMITTEE_MEMBER" ? "MAJOR" : "MINOR";

  useEffect(() => {
    loadReports();
  }, []);

  const loadReports = async () => {
    setLoading(true);
    try {
      const res = await api.get("/committee-reports/pending");
      const data = res.data.data || res.data;
      setReports(Array.isArray(data) ? data : []);
    } catch {
      setError("Failed to load committee reports");
    } finally {
      setLoading(false);
    }
  };

  const formatDate = (d) => {
    if (!d) return "—";
    return new Date(d).toLocaleDateString("en-GB", {
      day: "2-digit", month: "short", year: "numeric",
    });
  };

  return (
    <div className="tec-page">
      <div className="tec-page-header">
        <div className="tec-header-icon">🏛️</div>
        <div>
          <h1 className="tec-page-title">{committeeType} Committee — My Work</h1>
          <p className="tec-page-sub">
            Review and decide on committee reports assigned to {committeeType} Committee
          </p>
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
          <div className="tec-hint-icon">✅</div>
          <p>No pending committee reports at this time</p>
        </div>
      ) : (
        <div className="dashboard-table-card" style={{ marginTop: "1.5rem" }}>
          <div className="dashboard-table-header">
            <h2>PENDING COMMITTEE REPORTS</h2>
            <span className="record-count">{reports.length} record{reports.length !== 1 ? "s" : ""}</span>
          </div>
          <table className="table">
            <thead>
              <tr>
                <th>Job Number</th>
                <th>Method</th>
                <th>Committee</th>
                <th>Total Amount (MYR)</th>
                <th>Generated At</th>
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
                    <td>
                      <span className={`tec-badge ${rep.committeeType === "MAJOR" ? "tec-badge-clarify" : "tec-badge-approved"}`}>
                        {rep.committeeType}
                      </span>
                    </td>
                    <td>{parseFloat(rep.totalAmountJob || 0).toFixed(2)}</td>
                    <td>{formatDate(rep.generatedAt)}</td>
                    <td>
                      <span className={`tec-badge ${cls}`}>{label}</span>
                    </td>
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