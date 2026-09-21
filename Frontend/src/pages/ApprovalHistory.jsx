import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { Eye } from "lucide-react";
import api from "../api/client";
import Card from "../components/Card";
import Alert from "../components/Alert";
import UrgentBadge from "../components/UrgentBadge";
import { urgentRowClass } from "../utils/urgency";

const DECISION_BADGE = {
  APPROVED: { label: "Approved", cls: "badge-success" },
  REJECTED: { label: "Rejected", cls: "badge-danger" },
  CLARIFICATION_REQUESTED: { label: "Clarification Requested", cls: "badge-orange" },
  PENDING: { label: "Feedback Sent — Pending", cls: "badge-warning" },
  ACCEPTED: { label: "Feedback Accepted by Requester", cls: "badge-success" },
  SPEC_APPROVED: { label: "Specification Approved", cls: "badge-success" },
};

export default function ApprovalHistory() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => { load(); }, []);

  const load = async () => {
    try {
      const res = await api.get("/approvals/mine/history");
      setRows(res.data.data || res.data || []);
    } catch {
      setError("Failed to load approval history");
    } finally {
      setLoading(false);
    }
  };

  if (loading) return <div className="loading-state"><div className="loading-spinner" />Loading...</div>;

  return (
    <div className="dashboard">
      <div className="page-header">
        <h1 className="page-title">Approval History</h1>
      </div>

      {error && <Alert type="error">{error}</Alert>}

      {rows.length === 0 ? (
        <Card className="empty-state"><p>You haven't made any approval decisions yet</p></Card>
      ) : (
        <div className="dashboard-table-card">
          <div className="dashboard-table-header">
            <h2>Your Past Decisions</h2>
            <span className="record-count">{rows.length} records</span>
          </div>
          <table className="table">
            <thead>
              <tr>
                <th>Request ID</th>
                <th>Item</th>
                <th>Department</th>
                <th>Amount</th>
                <th>Your Decision</th>
                <th>Notes</th>
                <th>Decided At</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const badge = DECISION_BADGE[r.decision] || { label: r.decision, cls: "badge-info" };
                const amount = r.items?.length > 0
                  ? r.items.reduce((s, i) => s + parseFloat(i.estimated_cost || 0), 0)
                  : parseFloat(r.estimated_cost || 0);
                return (
                  <tr key={r.approval_id} className={urgentRowClass(r)}>
                    <td>
                      <strong>{r.request_id || `#${r.request_id_num}`}</strong>
                      <UrgentBadge request={r} />
                    </td>
                    <td>{r.items?.length > 0 ? r.items.map((i, idx) => <div key={idx}>• {i.item_name}</div>) : r.item_name}</td>
                    <td>{r.department || "No Department"}</td>
                    <td>Rs. {amount.toFixed(2)}</td>
                    <td><span className={`badge ${badge.cls}`}>{badge.label}</span></td>
                    <td>{r.comments || "—"}</td>
                    <td>{r.decided_at ? new Date(r.decided_at).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "—"}</td>
                    <td>
                      <Link
                        to={`/request/${r.request_id_num}`}
                        className="btn btn-sm btn-secondary"
                        title="View full request"
                      >
                        <Eye size={15} />
                      </Link>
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