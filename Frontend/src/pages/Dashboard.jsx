import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { Plus, Eye } from "lucide-react";
import api from "../api/client";
import Card from "../components/Card";
import Button from "../components/Button";
import Alert from "../components/Alert";
import "./Dashboard.css";

const ICT_DIRECTOR_ROLES = [
  "DIRECTOR_ICT_KULIYAPITIYA",
  "DIRECTOR_ICT_MAKANDURA",
];

const ROLE_LABELS = {
  DEAN: "Dean",
  REGISTRAR: "Registrar",
  BURSAR: "Bursar",
  VICE_CHANCELLOR: "Vice Chancellor",
  DIRECTOR_ICT_KULIYAPITIYA: "Director ICT",
  DIRECTOR_ICT_MAKANDURA: "Director ICT",
  SPECIFICATION_CHECKER: "Specification Checker",
  MAINTENANCE_ENGINEER: "Maintenance Engineer",
  SUPPLY_BRANCH: "Supply Branch",
};

const getRoleLabel = (role) => ROLE_LABELS[role] || role;

const getSmartStatus = (req) => {
  const { status, active_approver_role, rejected_by_role, clarification_by_role } = req;
  switch (status) {
    case "SUBMITTED":
      return { label: "Submitted", badge: "badge-info" };
    case "SPEC_REVIEW_PENDING":
      return { label: "Pending ICT Director Review", badge: "badge-warning" };
    case "SPEC_REWORK_REQUESTED":
      return { label: "Rework Requested by ICT Director", badge: "badge-warning" };
    case "SPEC_RETURNED_TO_REQUESTER":
      return { label: "Returned — Action Required", badge: "badge-purple" };
    case "SPEC_CONFIRMED_BY_REQUESTER":
      return { label: "Spec Confirmed", badge: "badge-info" };
    case "APPROVAL_PENDING":
      if (active_approver_role) {
        return { label: `Awaiting ${getRoleLabel(active_approver_role)} Approval`, badge: "badge-warning" };
      }
      return { label: "Awaiting Approval", badge: "badge-warning" };
    case "CLARIFICATION_REQUESTED":
      if (clarification_by_role) {
        return { label: `Clarification Needed by ${getRoleLabel(clarification_by_role)}`, badge: "badge-orange" };
      }
      return { label: "Clarification Needed", badge: "badge-orange" };
    case "REJECTED":
      if (rejected_by_role) {
        return { label: `Rejected by ${getRoleLabel(rejected_by_role)}`, badge: "badge-danger" };
      }
      return { label: "Rejected", badge: "badge-danger" };
    case "APPROVED":
      return { label: "Approved — With Supply Branch", badge: "badge-success" };
    case "PROCUREMENT_STARTED":
      return { label: "In Procurement", badge: "badge-info" };
    case "CLERK_ASSIGNED":
      return { label: "Clerk Assigned", badge: "badge-info" };
    case "CATEGORY_SELECTED":
      return { label: "Category Selected", badge: "badge-info" };
    case "COMPLETED":
      return { label: "Completed", badge: "badge-success" };
    default:
      return { label: status, badge: "badge-info" };
  }
};

const getTecStatusBadge = (status) => {
  switch (status) {
    case "PENDING": return { label: "Pending", badge: "badge-warning" };
    case "APPROVED": return { label: "Approved", badge: "badge-success" };
    case "REJECTED": return { label: "Rejected", badge: "badge-danger" };
    case "CLARIFICATION_REQUESTED": return { label: "Clarification Needed", badge: "badge-orange" };
    default: return { label: status || "—", badge: "badge-info" };
  }
};

const getCommitteeStatusBadge = (status) => {
  switch (status) {
    case "PENDING": return { label: "Pending Review", badge: "badge-warning" };
    case "APPROVED": return { label: "Approved", badge: "badge-success" };
    case "REJECTED": return { label: "Rejected", badge: "badge-danger" };
    case "CLARIFICATION_REQUESTED": return { label: "Clarification Needed", badge: "badge-orange" };
    case "RECOMMEND_AMENDMENT": return { label: "Amendment Recommended", badge: "badge-purple" };
    default: return { label: status || "—", badge: "badge-info" };
  }
};

export default function Dashboard({ user, forceEndpoint }) {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const isICTDirector = ICT_DIRECTOR_ROLES.includes(user?.role);
  const isDean = user?.role === "DEAN";
  const isMyRequestsView = !!forceEndpoint;
  const isTecBoard = user?.role === "TEC_BOARD_MEMBER";
  const isCommitteeMember =
    user?.role === "MINOR_COMMITTEE_MEMBER" || user?.role === "MAJOR_COMMITTEE_MEMBER";

  useEffect(() => {
    loadRequests();
  }, [user?.role, forceEndpoint]);

  const loadRequests = async () => {
    try {
      let endpoint = forceEndpoint || "/requests/mine";

      if (!forceEndpoint) {
        if (user?.role === "REQUESTING_OFFICER") {
          endpoint = "/requests/mine";
        } else if (["DEAN", "REGISTRAR", "BURSAR", "VICE_CHANCELLOR"].includes(user?.role)) {
          endpoint = "/approvals/mine/pending";
        } else if ([
          "DIRECTOR_ICT_KULIYAPITIYA",
          "DIRECTOR_ICT_MAKANDURA",
          "MAINTENANCE_ENGINEER",
          "SPECIFICATION_CHECKER",
        ].includes(user?.role)) {
          endpoint = "/requests/assigned/specification";
        } else if (user?.role === "SUPPLY_BRANCH") {
          endpoint = "/requests/approved/without-jobs";
        } else if (user?.role === "SUBJECT_CLERK") {
          endpoint = "/procurement/jobs/assigned";
        } else if (user?.role === "TEC_BOARD_MEMBER") {
          endpoint = "/tec-board/schedules/all";
        } else if (isCommitteeMember) {
          endpoint = "/committee-reports/pending";
        }
      }

      const response = await api.get(endpoint);
      let data = response.data.data || response.data;

      if (
        user?.role === "SUBJECT_CLERK" ||
        user?.role === "TEC_BOARD_MEMBER" ||
        isCommitteeMember
      ) {
        setRequests(Array.isArray(data) ? data : []);
      } else if (Array.isArray(data)) {
        const requestsWithItems = await Promise.all(
          data.map(async (req) => {
            try {
              const detailRes = await api.get(`/requests/${req.id}`);
              const detail = detailRes.data.data || detailRes.data;
              return { ...req, items: detail.items || [] };
            } catch {
              return { ...req, items: [] };
            }
          })
        );
        setRequests(requestsWithItems);
      } else {
        setRequests(Array.isArray(data) ? data : []);
      }
    } catch {
      setError("Failed to load requests");
    } finally {
      setLoading(false);
    }
  };

  const getTableTitle = () => {
    if (isMyRequestsView) return "My Submitted Requests";
    if (isTecBoard) return "TEC Schedules";
    if (isCommitteeMember) return "Pending Committee Reports";
    if (user?.role === "SUBJECT_CLERK") return "My Assigned Jobs";
    if (isICTDirector) return "Pending Work";
    if (isDean) return "Pending Approvals";
    if (["REGISTRAR", "BURSAR", "VICE_CHANCELLOR"].includes(user?.role)) return "Pending Approvals";
    if (user?.role === "SUPPLY_BRANCH") return "Pending Work";
    if (user?.role === "MAINTENANCE_ENGINEER" || user?.role === "SPECIFICATION_CHECKER") return "Pending Work";
    return "My Work";
  };

  const showNewRequestBtn =
    user?.role === "REQUESTING_OFFICER" ||
    (isICTDirector && isMyRequestsView) ||
    (isDean && isMyRequestsView);

  return (
    <div className="dashboard">
      {showNewRequestBtn && (
        <div className="dashboard-header">
          <Link to="/request/new" className="btn btn-primary">
            <Plus size={17} />
            <span>New Request</span>
          </Link>
        </div>
      )}

      {error && <Alert type="error">{error}</Alert>}

      {loading ? (
        <div className="loading-state">
          <div className="loading-spinner" />
          Loading requests...
        </div>
      ) : requests.length === 0 ? (
        <Card className="empty-state">
          <p>No pending work found</p>
          {showNewRequestBtn && (
            <Link to="/request/new" className="btn btn-primary mt-2">
              Create Your First Request
            </Link>
          )}
        </Card>
      ) : (
        <div className="dashboard-table-card">
          <div className="dashboard-table-header">
            <h2>{getTableTitle()}</h2>
            <span className="record-count">
              {requests.length} record{requests.length !== 1 ? "s" : ""}
            </span>
          </div>
          <table className="table">
            <thead>
              <tr>
                {isCommitteeMember ? (
                  <>
                    <th>Job Number</th>
                    <th>Method</th>
                    <th>Committee</th>
                    <th>Total Amount</th>
                    <th>Generated At</th>
                    <th>Status</th>
                    <th>Action</th>
                  </>
                ) : isTecBoard ? (
                  <>
                    <th>Job Number</th>
                    <th>Method</th>
                    <th>Sent By</th>
                    <th>Sent At</th>
                    <th>Status</th>
                  </>
                ) : user?.role === "SUBJECT_CLERK" ? (
                  <>
                    <th>Job Number</th>
                    <th>Method</th>
                    <th>Item Name</th>
                    <th>Department</th>
                    <th>Status</th>
                  </>
                ) : (
                  <>
                    <th>Request ID</th>
                    <th>Item Name</th>
                    <th>Department</th>
                    <th>Status</th>
                    <th>Amount</th>
                    <th>Action</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody>
              {requests.map((req) => {
                const { label, badge } = getSmartStatus(req);
                return (
                  <tr key={req.approvalId || req.id}>
                    {isCommitteeMember ? (
                      <>
                        <td><strong>{req.jobNumber}</strong></td>
                        <td>{req.procurementMethod || "—"}</td>
                        <td>
                          <span className={`badge ${req.committeeType === "MAJOR" ? "badge-warning" : "badge-info"}`}>
                            {req.committeeType}
                          </span>
                        </td>
                        <td>MYR {parseFloat(req.totalAmountJob || 0).toFixed(2)}</td>
                        <td>
                          {req.generatedAt
                            ? new Date(req.generatedAt).toLocaleDateString("en-GB", {
                                day: "2-digit", month: "short", year: "numeric",
                              })
                            : "—"}
                        </td>
                        <td>
                          <span className={`badge ${getCommitteeStatusBadge(req.status).badge}`}>
                            {getCommitteeStatusBadge(req.status).label}
                          </span>
                        </td>
                        <td>
                          <Link
                            to={`/committee-approval/${req.approvalId}`}
                            className="btn btn-sm btn-secondary"
                          >
                            <Eye size={15} />
                          </Link>
                        </td>
                      </>
                    ) : isTecBoard ? (
                      <>
                        <td><strong>{req.jobNumber}</strong></td>
                        <td>{req.procurementMethod || "—"}</td>
                        <td>{req.sentBy || "—"}</td>
                        <td>
                          {req.sentAt
                            ? new Date(req.sentAt).toLocaleDateString("en-GB", {
                                day: "2-digit", month: "short", year: "numeric",
                              })
                            : "—"}
                        </td>
                        <td>
                          <span className={`badge ${getTecStatusBadge(req.status).badge}`}>
                            {getTecStatusBadge(req.status).label}
                          </span>
                        </td>
                      </>
                    ) : user?.role === "SUBJECT_CLERK" ? (
                      <>
                        <td><strong>{req.job_number}</strong></td>
                        <td>{req.procurement_method}</td>
                        <td>
                          {req.items?.length > 0
                            ? req.items.map((item, idx) => <div key={idx}>{item.item_name}</div>)
                            : "—"}
                        </td>
                        <td>
                          {req.items?.length > 0
                            ? req.items.map((item, idx) => <div key={idx}>{item.department}</div>)
                            : "—"}
                        </td>
                        <td>
                          <span className={`badge ${badge}`}>{label}</span>
                        </td>
                      </>
                    ) : (
                      <>
                        <td><strong>{req.request_id || `#${req.id}`}</strong></td>
                        <td>
                          {req.items && req.items.length > 0
                            ? req.items.map((item, idx) => <div key={idx}>• {item.item_name}</div>)
                            : req.item_name}
                        </td>
                        <td>{req.faculty || req.department}</td>
                        <td>
                          <span className={`badge ${badge}`}>{label}</span>
                        </td>
                        <td>
                          {req.items && req.items.length > 0
                            ? `Rs. ${req.items.reduce((sum, i) => sum + parseFloat(i.estimated_cost || 0), 0).toFixed(2)}`
                            : `Rs. ${req.estimated_cost}`}
                        </td>
                        <td>
                          <Link to={`/request/${req.id}`} className="btn btn-sm btn-secondary">
                            <Eye size={15} />
                          </Link>
                        </td>
                      </>
                    )}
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