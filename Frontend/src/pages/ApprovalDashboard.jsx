import { useState, useEffect, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import api from "../api/client";
import Card from "../components/Card";
import Button from "../components/Button";
import TextArea from "../components/TextArea";
import Alert from "../components/Alert";
import Modal from "../components/Modal";
import "./ApprovalDashboard.css";
import { hasPerm, PERM } from "../utils/permissions";
import { budgetEndpoints } from "../api/budgetEndpoints";
import { RequestBudgetPanel } from "../components/BudgetNotice";
import { RequestDocuments } from "../components/RequestDocuments";
import UrgentBadge, { UrgentReason } from "../components/UrgentBadge";
import { urgentRowClass } from "../utils/urgency";
// Every item in a request shares one type — RequestSubmission propagates the
// first item's selection to the rest and locks the field, so the category is
// a property of the request. Shown once, not repeated on every item.
const requestCategory = (items = []) => {
  const types = [...new Set((items || []).map((i) => i.item_type).filter(Boolean))];
  if (types.length !== 1) return null;
  const t = types[0];
  return {
    key:   t === "IT" ? "it" : "non-it",
    label: t === "IT" ? "IT Equipment" : t === "NON_IT" ? "Non-IT Equipment" : t,
  };
};

export default function ApprovalDashboard({ user }) {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [isReviewModalOpen, setIsReviewModalOpen] = useState(false);
  const [isApproverSelectionOpen, setIsApproverSelectionOpen] = useState(false);
  const [notes, setNotes] = useState("");
  const [actionLoading, setActionLoading] = useState(false);
  const [action, setAction] = useState("approve");
  const [mppChecks, setMppChecks] = useState({
    existsInMpp: false,
    amountWithinAllocation: false,
    fundingSourceValid: false,
    justificationAppropriate: false,
  });
  const [selectedApprovers, setSelectedApprovers] = useState([]);
  const [approverNotes, setApproverNotes] = useState("");
  const [approverLoading, setApproverLoading] = useState(false);
  const [availableApprovers, setAvailableApprovers] = useState({
    registrar: null,
    bursar: null,
    vice_chancellor: null,
  });

  const showMppChecks = hasPerm(user, PERM.MPP_VERIFICATION_CHECKS);
  const isRegistrar = user?.role === "REGISTRAR";
  const [requestBudget, setRequestBudget] = useState(null);
  const [budgetFlags, setBudgetFlags] = useState({});
  const [searchParams, setSearchParams] = useSearchParams();
  const [confirmDecision, setConfirmDecision] = useState(null);

  useEffect(() => {
    loadPendingApprovals();
    if (showMppChecks) {
      loadAvailableApprovers();
    }
  }, []);

  // Opened from "My Work": ?request=<id> deep-links straight into the review
  // modal for that row, so the user doesn't have to find it in the list again.
  // The ref guards against reopening if the list refreshes; the param is
  // stripped afterwards so a manual refresh doesn't pop the modal back up.
  const autoOpenedRef = useRef(false);

  useEffect(() => {
    const target = searchParams.get("request");
    if (!target || autoOpenedRef.current || requests.length === 0) return;

    const match = requests.find((r) => String(r.id) === String(target));
    if (!match) return;

    autoOpenedRef.current = true;
    setConfirmDecision(null);
    handleReviewClick(match);
    searchParams.delete("request");
    setSearchParams(searchParams, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requests, searchParams]);

  const loadPendingApprovals = async () => {
    try {
      const response = await api.get("/approvals/mine/pending");
      let data = response.data.data || response.data;
      let list = [];
      if (Array.isArray(data)) {
        list = data;
      } else if (data && data.requests) {
        list = data.requests;
      }
      setRequests(list);
      if (list.length) {
        budgetEndpoints
          .flags(list.map((r) => r.id))
          .then((res) => setBudgetFlags(res.data.flags || {}))
          .catch(() => setBudgetFlags({}));
      }
    } catch (err) {
      console.error("Error loading approvals:", err);
      setError("Failed to load approvals");
    } finally {
      setLoading(false);
    }
  };

  const loadAvailableApprovers = async () => {
    try {
      const [regRes, bursarRes, vcRes] = await Promise.all([
        api.get("/auth/users/by-role/REGISTRAR"),
        api.get("/auth/users/by-role/BURSAR"),
        api.get("/auth/users/by-role/VICE_CHANCELLOR"),
      ]);
      setAvailableApprovers({
        registrar: (regRes.data.data || regRes.data)[0] || null,
        bursar: (bursarRes.data.data || bursarRes.data)[0] || null,
        vice_chancellor: (vcRes.data.data || vcRes.data)[0] || null,
      });
    } catch (err) {
      console.error("Error loading approvers:", err);
    }
  };

  const handleReviewClick = (request) => {
    setSelectedRequest(request);
    setAction("approve");
    setNotes("");
    setMppChecks({
      existsInMpp: false,
      amountWithinAllocation: false,
      fundingSourceValid: false,
      justificationAppropriate: false,
    });
    setIsReviewModalOpen(true);

    setRequestBudget(null);
    budgetEndpoints
      .forRequest(request.id)
      .then((res) => setRequestBudget(res.data?.budget ? res.data : null))
      .catch(() => setRequestBudget(null));
  };

  const handleMppCheckChange = (key) => {
    setMppChecks((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleApproverToggle = (approverId) => {
    if (!approverId) return;
    setSelectedApprovers((prev) =>
      prev.includes(approverId)
        ? prev.filter((id) => id !== approverId)
        : [...prev, approverId]
    );
  };

  const allMppChecksConfirmed = Object.values(mppChecks).every(Boolean) && !requestBudget?.over;

  // The verification panel only renders for MPP-funded requests, so requiring
  // the checks for every funding source left the Approve button permanently
  // disabled with no checkboxes on screen to satisfy it.
  const mppChecksRequired =
    showMppChecks && selectedRequest?.funding_source === "MPP";
  const mppBlocking = mppChecksRequired && !allMppChecksConfirmed;

  const handleApproveClick = () => {
    if (mppBlocking) {
      setError("Please confirm all MPP verification checks before approving");
      return;
    }
    setConfirmDecision("approve");
  };

  const handleSubmitDecision = async (overrideAction) => {
    if (!selectedRequest) {
      setError("No request selected");
      return;
    }

    const currentAction = overrideAction || action;

    if (currentAction === "reject" && !notes.trim()) {
      setError("Please provide a reason for rejection");
      return;
    }

    setActionLoading(true);
    setError("");
    try {
      const decisionMap = {
        approve: "APPROVED",
        reject: "REJECTED",
        clarification: "CLARIFICATION_REQUESTED",
      };

      const decision = decisionMap[currentAction] || currentAction.toUpperCase();
      const payload = {
        decision,
        notes: notes.trim() || "Approved",
      };

      await api.post(`/approvals/${selectedRequest.id}/decision`, payload);

      setConfirmDecision(null);
      setIsReviewModalOpen(false);
      setError("");
      setSelectedRequest(null);
      setNotes("");
      setAction("approve");

      setTimeout(() => {
        loadPendingApprovals();
      }, 500);
    } catch (err) {
      const errorMsg =
        err.response?.data?.message || err.message || "Failed to submit approval decision";
      setError(errorMsg);
    } finally {
      setActionLoading(false);
    }
  };

  const handleSubmitApproverSelection = async () => {
    if (!selectedRequest) {
      setError("No request selected");
      return;
    }

    setApproverLoading(true);
    setError("");
    try {
      await api.post(`/approvals/${selectedRequest.id}/select-approvers`, {
        selectedApproverIds: selectedApprovers,
        notes: approverNotes,
      });

      setIsApproverSelectionOpen(false);
      setError("");
      setSelectedRequest(null);
      setApproverNotes("");
      setSelectedApprovers([]);

      setTimeout(() => {
        loadPendingApprovals();
      }, 500);
    } catch (err) {
      const errorMsg =
        err.response?.data?.message || err.message || "Failed to select approvers";
      setError(errorMsg);
    } finally {
      setApproverLoading(false);
    }
  };

  if (loading) return <div className="loading-state">Loading approvals...</div>;

  return (
    <div className="approval-dashboard">
      <div className="page-header">
        <h1>Approval Dashboard</h1>
      </div>

      {error && <Alert type="error">{error}</Alert>}

      {requests.length === 0 ? (
        <Card className="empty-state">
          <p>No requests pending your approval</p>
        </Card>
      ) : (
        <div className="dashboard-table-card">
          <div className="dashboard-table-header">
            <h2>MY APPROVALS</h2>
            <span className="record-count">{requests.length} records</span>
          </div>
          <table className="table">
            <thead>
              <tr>
                <th>Request ID</th>
                <th>Item</th>
                <th>Department</th>
                <th>Amount</th>
                <th>Funding</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {requests.map((req) => (
                <tr key={req.id} className={[urgentRowClass(req), budgetFlags[req.id]?.over ? "row-over-budget" : ""].filter(Boolean).join(" ") || undefined}>
                  <td>
                    <strong>{req.request_id || `#${req.id}`}</strong>
                    <UrgentBadge request={req} />
                    {budgetFlags[req.id]?.over && <span className="budget-over-pill">Over budget</span>}
                  </td>
                  <td>
                    {req.items && req.items.length > 0
                      ? req.items.map((item, i) => <div key={i}>• {item.item_name}</div>)
                      : req.item_name}
                  </td>
                  <td>{req.department || "No Department"}</td>
                  <td>
                    Rs. {req.items && req.items.length > 0
                      ? req.items.reduce((sum, item) => sum + parseFloat(item.estimated_cost || 0), 0).toFixed(2)
                      : parseFloat(req.estimated_cost || 0).toFixed(2)}
                  </td>
                  <td>{req.funding_source}</td>
                  <td>
                    <div className="action-buttons">
                      <Button size="sm" variant="success" onClick={() => handleReviewClick(req)}>
                        Review
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        isOpen={isReviewModalOpen}
        onClose={() => setIsReviewModalOpen(false)}
        title="Review Purchase Request"
      >
        {selectedRequest && (
          <div className="review-modal">
            <div className="rv-head">
              <div className="rv-head-main">
                <span className="rv-head-label">Request</span>
                <span className="rv-head-id">
                  {selectedRequest.request_id || selectedRequest.id}
                </span>
              </div>
              <UrgentBadge request={selectedRequest} detailed onDark className="rv-urgent-chip" />
              <div className="rv-head-total">
                <span className="rv-head-label">Total</span>
                <span className="rv-head-amount">
                  Rs. {parseFloat(
                    selectedRequest.total_amount ||
                    (selectedRequest.items || []).reduce((sum, i) => sum + parseFloat(i.estimated_cost || 0), 0) ||
                    selectedRequest.estimated_cost || 0
                  ).toFixed(2)}
                </span>
              </div>
            </div>

            <UrgentReason request={selectedRequest} />

            <div className="rv-meta">
              <div className="rv-meta-cell">
                <span className="rv-k">Department</span>
                <span className="rv-v">{selectedRequest.department || "No Department"}</span>
              </div>
              <div className="rv-meta-cell">
                <span className="rv-k">Funding Source</span>
                <span className="rv-v">{selectedRequest.funding_source || "—"}</span>
              </div>
              <div className="rv-meta-cell">
                <span className="rv-k">Items</span>
                <span className="rv-v">{(selectedRequest.items || []).length || 1}</span>
              </div>
            </div>

            <div className="modal-section">
              <h3 className="section-title section-title-row">
                <span>Item Details</span>
                {requestCategory(selectedRequest.items) && (
                  <span className={`item-type-chip ${requestCategory(selectedRequest.items).key}`}>
                    {requestCategory(selectedRequest.items).label}
                  </span>
                )}
              </h3>
              {selectedRequest.items && selectedRequest.items.length > 0 ? (
                selectedRequest.items.map((item, i) => (
                  <div className="rv-item" key={i}>
                    <div className="rv-item-head">
                      <span className="rv-item-num">{i + 1}</span>
                      <span className="rv-item-name">{item.item_name}</span>
                    </div>
                    <div className="rv-item-body">
                      <div className="rv-row">
                        <span className="rv-k">Description</span>
                        <span className="rv-v">{item.item_description || "—"}</span>
                      </div>
                      <div className="rv-row">
                        <span className="rv-k">Specifications</span>
                        <span className="rv-v">{item.technical_specifications || "—"}</span>
                      </div>
                      <div className="rv-row rv-row-inline">
                        <div>
                          <span className="rv-k">Quantity</span>
                          <span className="rv-v">{item.quantity || "—"}</span>
                        </div>
                        <div className="rv-cost">
                          <span className="rv-k">Estimated Cost</span>
                          <span className="rv-v rv-cost-value">
                            Rs. {parseFloat(item.estimated_cost || 0).toFixed(2)}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                ))
              ) : (
                <div className="rv-item">
                  <div className="rv-item-head">
                    <span className="rv-item-num">1</span>
                    <span className="rv-item-name">{selectedRequest.item_name}</span>
                  </div>
                  <div className="rv-item-body">
                    <div className="rv-row">
                      <span className="rv-k">Description</span>
                      <span className="rv-v">{selectedRequest.item_description || "—"}</span>
                    </div>
                    <div className="rv-row">
                      <span className="rv-k">Specifications</span>
                      <span className="rv-v">{selectedRequest.technical_specifications || "—"}</span>
                    </div>
                    <div className="rv-row rv-row-inline">
                      <div>
                        <span className="rv-k">Quantity</span>
                        <span className="rv-v">{selectedRequest.quantity || "—"}</span>
                      </div>
                      <div className="rv-cost">
                        <span className="rv-k">Estimated Cost</span>
                        <span className="rv-v rv-cost-value">
                          Rs. {parseFloat(selectedRequest.estimated_cost || 0).toFixed(2)}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="modal-section">
              <h3 className="section-title">Supporting Documents</h3>
              <RequestDocuments requestId={selectedRequest.id} />
            </div>

            <div className="modal-section">
              <h3 className="section-title">Justification</h3>
              <div className="justification-box">
                <p>{selectedRequest.justification || "No justification provided"}</p>
              </div>
            </div>

            {(requestBudget || (showMppChecks && selectedRequest.funding_source === "MPP")) && (
              <div className="modal-section">
                <h3 className="section-title">Budget</h3>
                <RequestBudgetPanel data={requestBudget} fundingSource={selectedRequest.funding_source} />
              </div>
            )}

            {showMppChecks && selectedRequest.funding_source === "MPP" && action === "approve" && (
              <div className="modal-section">
                <h3 className="section-title">MPP Verification Checks</h3>
                <p className="section-desc">Please verify all items below before approving:</p>
                <div className="mpp-check-list">
                  <label className="mpp-check-item">
                    <input type="checkbox" checked={mppChecks.existsInMpp} onChange={() => handleMppCheckChange("existsInMpp")} />
                    <span>Item exists in the Master Procurement Plan (MPP)</span>
                  </label>
                  <label className={`mpp-check-item${requestBudget?.over ? " mpp-check-blocked" : ""}`}>
                    <input
                      type="checkbox"
                      checked={mppChecks.amountWithinAllocation && !requestBudget?.over}
                      disabled={!!requestBudget?.over}
                      onChange={() => handleMppCheckChange("amountWithinAllocation")}
                    />
                    <span>
                      Amount does not exceed MPP allocation
                      {requestBudget?.over && (
                        <small className="mpp-check-note">
                          Cannot be confirmed — this request is more than the available budget. You can reject it or request clarification.
                        </small>
                      )}
                    </span>
                  </label>
                  <label className="mpp-check-item">
                    <input type="checkbox" checked={mppChecks.fundingSourceValid} onChange={() => handleMppCheckChange("fundingSourceValid")} />
                    <span>Funding source is valid</span>
                  </label>
                  <label className="mpp-check-item">
                    <input type="checkbox" checked={mppChecks.justificationAppropriate} onChange={() => handleMppCheckChange("justificationAppropriate")} />
                    <span>Justification is appropriate</span>
                  </label>
                </div>
              </div>
            )}

            <div className="modal-section">
              <h3 className="section-title">Your Decision</h3>
              <div className={`decision-buttons ${isRegistrar ? "decision-buttons-two" : ""}`}>
                <button
                  className={`decision-btn approve-btn ${action === "approve" ? "active" : ""}`}
                  onClick={() => setAction("approve")}
                  disabled={actionLoading}
                >
                  ✓ Approve
                </button>
                <button
                  className={`decision-btn reject-btn ${action === "reject" ? "active" : ""}`}
                  onClick={() => setAction("reject")}
                  disabled={actionLoading}
                >
                  ✗ Reject
                </button>
                {!isRegistrar && (
                  <button
                    className={`decision-btn clarify-btn ${action === "clarification" ? "active" : ""}`}
                    onClick={() => setAction("clarification")}
                    disabled={actionLoading}
                  >
                    ❓ Request Clarification
                  </button>
                )}
              </div>
            </div>

            <div className="modal-section">
              <h3 className="section-title">
                {action === "approve"
                  ? "Approval Notes"
                  : action === "reject"
                  ? "Rejection Reason *"
                  : "Clarification Request"}
              </h3>
              <TextArea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={
                  action === "approve"
                    ? "Add any approval notes (optional)"
                    : action === "reject"
                    ? "Explain why you are rejecting this request (required)"
                    : "Explain what clarification is needed (required)"
                }
                required={action !== "approve"}
              />
            </div>

            <div className="modal-actions">
              {action === "approve" ? (
                <Button
                  variant="success"
                  onClick={handleApproveClick}
                  disabled={mppBlocking || actionLoading}
                >
                  {actionLoading ? "Processing..." : "Approve"}
                </Button>
              ) : (
                <Button
                  variant={action === "reject" ? "danger" : "secondary"}
                  onClick={() => setConfirmDecision(action)}
                  disabled={action !== "approve" && !notes.trim() || actionLoading}
                >
                  {actionLoading ? "Processing..." : "Submit Decision"}
                </Button>
              )}
              {mppBlocking && (
                <p className="decision-blocked-note">
                  Confirm all MPP verification checks above to enable approval.
                </p>
              )}
              <Button variant="secondary" onClick={() => setIsReviewModalOpen(false)} disabled={actionLoading}>
                Cancel
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Decisions are irreversible once submitted, so each one is confirmed.
          Rendered above the review modal (z-index 2000) rather than replacing
          its buttons, so the request stays readable while deciding. */}
      {confirmDecision && selectedRequest && (
        <div
          className="ap-confirm-overlay"
          onClick={() => !actionLoading && setConfirmDecision(null)}
        >
          <div className="ap-confirm-dialog" onClick={(e) => e.stopPropagation()}>
            <div className={`ap-confirm-head ${confirmDecision}`}>
              <h3>
                {confirmDecision === "approve" ? "Approve Request"
                  : confirmDecision === "reject" ? "Reject Request"
                  : "Request Clarification"}
              </h3>
            </div>

            <div className="ap-confirm-body">
              <p className="ap-confirm-lead">
                {confirmDecision === "approve"
                  ? "Approve this request and pass it to the next stage?"
                  : confirmDecision === "reject"
                  ? "Reject this request? The requester will have to start again."
                  : "Send this back to the requester for clarification?"}
              </p>
              <div className="ap-confirm-id">
                {selectedRequest.request_id || `#${selectedRequest.id}`}
              </div>
              <p className="ap-confirm-note">This decision cannot be undone.</p>
            </div>

            <div className="ap-confirm-foot">
              <button
                type="button"
                className={`ap-confirm-yes ${confirmDecision}`}
                onClick={() => handleSubmitDecision(confirmDecision)}
                disabled={actionLoading}
              >
                {actionLoading
                  ? "Processing…"
                  : confirmDecision === "approve" ? "Yes, Approve"
                  : confirmDecision === "reject" ? "Yes, Reject"
                  : "Yes, Send Back"}
              </button>
              <button
                type="button"
                className="ap-confirm-no"
                onClick={() => setConfirmDecision(null)}
                disabled={actionLoading}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      
    </div>
  );
}