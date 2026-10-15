import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Plus, Eye } from "lucide-react";
import api from "../api/client";
import Card from "../components/Card";
import Button from "../components/Button";
import Alert from "../components/Alert";
import UrgentBadge from "../components/UrgentBadge";
import { urgentRowClass, urgentStatusLabel } from "../utils/urgency";
import "./Dashboard.css";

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
  WORKS_ENGINEER: "Works Engineer",
};

const getRoleLabel = (role) => {
  if (ROLE_LABELS[role]) return ROLE_LABELS[role];
  if (!role) return role;
  return role
    .split("_")
    .map((w) => w.charAt(0) + w.slice(1).toLowerCase())
    .join(" ");
};

const getSmartStatus = (req) => {
  const { status, active_approver_role, rejected_by_role, clarification_by_role } = req;
  const urgentLabel = urgentStatusLabel(req);
  if (urgentLabel) {
    return { label: urgentLabel, badge: status === "APPROVED" ? "badge-purple" : "badge-warning" };
  }
  switch (status) {
    case "SUBMITTED":
      return { label: "Submitted", badge: "badge-info" };
    case "SPEC_REVIEW_PENDING":
      if (req.specification_checker_role) {
        return { label: `Awaiting ${getRoleLabel(req.specification_checker_role)} Approval`, badge: "badge-warning" };
      }
      return { label: "Pending Specification Review", badge: "badge-warning" };
    case "SPEC_REWORK_REQUESTED":
      if (req.specification_checker_role) {
        return { label: `Rework Requested by ${getRoleLabel(req.specification_checker_role)}`, badge: "badge-warning" };
      }
      return { label: "Rework Requested", badge: "badge-warning" };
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
  const [lastEndpoint, setLastEndpoint] = useState("");

  // ── Permission-based flags (no hardcoded roles) ──────────────────────────
  const permissions = user?.permissions || [];
  const hasPerm = (p) => permissions.map((x) => x.toUpperCase()).includes(p.toUpperCase());

  const isMyRequestsView = !!forceEndpoint;
  const isRequesterPerm = hasPerm("SUBMIT_REQUESTS");
  const isApprover = hasPerm("APPROVE_REQUESTS");
  const isSpecChecker = hasPerm("MANAGE_SPECIFICATIONS");
  const navigate = useNavigate();
  const isSupplyBranch = user?.work_queue_type === "PROCUREMENT";
  const isTecBoard = user?.work_queue_type === "TEC_BOARD";
  const isCommitteeMember = user?.work_queue_type === "COMMITTEE";
  const isSubjectClerk = user?.work_queue_type === "DELIVERY";

  // Clicking anywhere on a row takes the user straight into the work they have
  // to do on that request — the spec review or approval modal, already open.
  // Only the plain queues are wired up; the specialised ones (TEC, Committee,
  // Delivery, Procurement) are keyed on job numbers, not request ids, so their
  // rows stay as they were. The eye button is unaffected either way: it always
  // opens the read-only request detail page.
  const rowWorkTarget = (requestId) => {
    // "My Requests" lists the user's own submissions, not work assigned to
    // them. An approver opening their own request there must not be sent to
    // the approval screen for it — the eye button is the way in.
    if (isMyRequestsView) return null;
    if (user?.work_queue_type === "SPEC_REVIEW") return `/specification-review?request=${requestId}`;
    if (user?.work_queue_type === "APPROVALS")   return `/approvals?request=${requestId}`;
    return null;
  };

  // Requester status is derived from permissions/endpoint, not a hardcoded role list —
  // so any admin-created role with SUBMIT_REQUESTS works automatically.
  const isRequester = isMyRequestsView || isRequesterPerm || lastEndpoint === "/requests/mine";

  useEffect(() => {
    loadRequests();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.role, forceEndpoint]);

  const loadRequests = async () => {
    setLoading(true);
    setError("");
    try {
      let endpoint = forceEndpoint || "/requests/mine";
      let preloadedData = null;

     if (!forceEndpoint) {
        const wq = user?.work_queue_type;

        if (wq === "APPROVALS") {
          try {
            const pendingRes = await api.get("/approvals/mine/pending");
            preloadedData = pendingRes.data.data || pendingRes.data || [];
          } catch {
            preloadedData = [];
          }
          endpoint = "/approvals/mine/pending";
        } else if (wq === "SPEC_REVIEW") {
          try {
            const specRes = await api.get("/requests/assigned/specification");
            const specData = specRes.data.data || specRes.data || [];
            preloadedData = Array.isArray(specData) ? specData : [];
          } catch {
            preloadedData = [];
          }
          endpoint = "/requests/assigned/specification";
        } else if (wq === "PROCUREMENT") {
          endpoint = "/requests/approved/without-jobs";
          try {
            const [jobsRes, urgentRes] = await Promise.all([
              api.get(endpoint),
              api.get("/urgent/queue").catch(() => ({ data: { data: [] } })),
            ]);
            const standard = jobsRes.data.data || jobsRes.data || [];
            const urgent = urgentRes.data.data || urgentRes.data || [];
            preloadedData = [
              ...(Array.isArray(urgent) ? urgent : []),
              ...(Array.isArray(standard) ? standard : []),
            ];
          } catch {
            preloadedData = null;
          }
        } else if (wq === "DELIVERY") {
          endpoint = "/procurement/jobs/assigned";
        } else if (wq === "TEC_BOARD") {
          endpoint = "/tec-board/schedules/all";
        } else if (wq === "COMMITTEE") {
          endpoint = "/committee-reports/pending";
        } else {
          endpoint = "/requests/mine";
        }
      }

      setLastEndpoint(endpoint);

      const response = preloadedData
        ? { data: { data: preloadedData } }
        : await api.get(endpoint);
      let data = response.data.data || response.data;

      if (isSubjectClerk || isTecBoard || isCommitteeMember) {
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
    if (isSubjectClerk) return "My Assigned Jobs";
    if (requests.some((r) => r.decision === "PENDING" || r.approver_role)) return "Pending Approvals";
    if (isSpecChecker) return "Pending Work";
    if (isApprover) return "Pending Approvals";
    if (isSupplyBranch) return "Pending Work";
    if (lastEndpoint === "/requests/assigned/specification") return "Pending Work";
    if (lastEndpoint === "/approvals/mine/pending") return "Pending Approvals";
    if (isRequester) return "My Requests";
    return "My Work";
  };

  // Any requester-type view gets the New Request button
  const showNewRequestBtn = isRequester;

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
                ) : isSubjectClerk ? (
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
                    <th>View</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody>
              {requests.map((req) => {
                // Supply branch work list: an approved request is simply waiting for them.
                const { label, badge } = isSupplyBranch && !isMyRequestsView && req.status === "APPROVED"
                  ? { label: "Pending", badge: "badge-pending" }
                  : getSmartStatus(req);
                const workTarget = rowWorkTarget(req.id);
                return (
                  <tr
                    key={req.approvalId || req.id}
                    className={urgentRowClass(req, workTarget ? "row-clickable" : "")}
                    title={workTarget ? "Open this request for review" : undefined}
                    onClick={
                      workTarget
                        ? (e) => {
                            // Let the Action column keep its own behaviour.
                            if (e.target.closest("a, button")) return;
                            navigate(workTarget);
                          }
                        : undefined
                    }
                  >
                    {isCommitteeMember ? (
                      <>
                        <td><strong>{req.jobNumber}</strong></td>
                        <td>{req.procurementMethod || "—"}</td>
                        <td>
                          <span className={`badge ${req.committeeType === "MAJOR" ? "badge-warning" : "badge-info"}`}>
                            {req.committeeType}
                          </span>
                        </td>
                        <td>Rs. {parseFloat(req.totalAmountJob || 0).toFixed(2)}</td>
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
                    ) : isSubjectClerk ? (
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
                            ? req.items.map((item, idx) => <div key={idx}>{item.department || "No Department"}</div>)
                            : "—"}
                        </td>
                        <td>
                          <span className={`badge ${badge}`}>{label}</span>
                        </td>
                      </>
                    ) : (
                      <>
                        <td>
                          <strong>{req.request_id || `#${req.id}`}</strong>
                          <UrgentBadge request={req} />
                        </td>
                        <td>
                          {req.items && req.items.length > 0
                            ? req.items.map((item, idx) => <div key={idx}>• {item.item_name}</div>)
                            : req.item_name}
                        </td>
                        <td>{req.department || "No Department"}</td>
                        <td>
                          <span className={`badge ${badge}`}>{label}</span>
                        </td>
                        <td>
                          {req.items && req.items.length > 0
                            ? `Rs. ${req.items.reduce((sum, i) => sum + parseFloat(i.estimated_cost || 0), 0).toFixed(2)}`
                            : `Rs. ${req.estimated_cost}`}
                        </td>
                        <td>
                          <Link to={`/request/${req.id}`} state={{ from: isMyRequestsView ? "/my-requests" : "/dashboard" }} className="btn btn-sm btn-secondary">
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