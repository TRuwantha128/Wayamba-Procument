import { useState, useEffect } from "react";
import api from "../api/client";
import Card from "../components/Card";
import Button from "../components/Button";
import TextArea from "../components/TextArea";
import Alert from "../components/Alert";
import Modal from "../components/Modal";
import "./ApprovalDashboard.css";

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

  const isDean = user?.role === "DEAN";
  const isRegistrar = user?.role === "REGISTRAR";

  useEffect(() => {
    loadPendingApprovals();
    if (isDean) {
      loadAvailableApprovers();
    }
  }, []);

  const loadPendingApprovals = async () => {
    try {
      const response = await api.get("/approvals/mine/pending");
      let data = response.data.data || response.data;
      if (Array.isArray(data)) {
        setRequests(data);
      } else if (data && data.requests) {
        setRequests(data.requests);
      } else {
        setRequests([]);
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

  const allMppChecksConfirmed = Object.values(mppChecks).every(Boolean);

  const handleApproveClick = () => {
    if (isDean && !allMppChecksConfirmed) {
      setError("Please confirm all MPP verification checks before approving");
      return;
    }
    setIsReviewModalOpen(false);
    setAction("approve");
    setSelectedApprovers([]);
    setApproverNotes("");
    if (isDean) {
      setIsApproverSelectionOpen(true);
    } else {
      handleSubmitDecision("approve");
    }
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
                <tr key={req.id}>
                  <td><strong>{req.request_id || `#${req.id}`}</strong></td>
                  <td>
                    {req.items && req.items.length > 0
                      ? req.items.map((item, i) => <div key={i}>• {item.item_name}</div>)
                      : req.item_name}
                  </td>
                  <td>{req.department}</td>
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
            <div className="modal-section">
              <h3 className="section-title">Request Details</h3>
              <div className="request-summary">
                <div className="summary-row">
                  <span className="summary-label">Request ID:</span>
                  <span className="summary-value">{selectedRequest.request_id || selectedRequest.id}</span>
                </div>
                <div className="summary-row">
                  <span className="summary-label">Department:</span>
                  <span className="summary-value">{selectedRequest.department}</span>
                </div>
                <div className="summary-row">
                  <span className="summary-label">Funding Source:</span>
                  <span className="summary-value">{selectedRequest.funding_source}</span>
                </div>
              </div>
            </div>

            <div className="modal-section">
              <h3 className="section-title">Item Details</h3>
              {selectedRequest.items && selectedRequest.items.length > 0 ? (
                selectedRequest.items.map((item, i) => (
                  <div
                    className="item-details"
                    key={i}
                    style={{
                      marginBottom: '1rem',
                      borderBottom: i < selectedRequest.items.length - 1 ? '1px solid #eee' : 'none',
                      paddingBottom: '0.75rem'
                    }}
                  >
                    <div className="item-detail-row">
                      <span className="detail-label">Item {i + 1}:</span>
                      <span className="detail-value">{item.item_name}</span>
                    </div>
                    <div className="item-detail-row">
                      <span className="detail-label">Description:</span>
                      <span className="detail-value">{item.item_description || "—"}</span>
                    </div>
                    <div className="item-detail-row">
                      <span className="detail-label">Specifications:</span>
                      <span className="detail-value">{item.technical_specifications || "—"}</span>
                    </div>
                    <div className="item-detail-row">
                      <span className="detail-label">Quantity:</span>
                      <span className="detail-value">{item.quantity || "—"}</span>
                    </div>
                    <div className="item-detail-row highlight">
                      <span className="detail-label">Estimated Cost:</span>
                      <span className="detail-value cost">
                        Rs. {parseFloat(item.estimated_cost || 0).toFixed(2)}
                      </span>
                    </div>
                  </div>
                ))
              ) : (
                <div className="item-details">
                  <div className="item-detail-row">
                    <span className="detail-label">Item Name:</span>
                    <span className="detail-value">{selectedRequest.item_name}</span>
                  </div>
                  <div className="item-detail-row">
                    <span className="detail-label">Description:</span>
                    <span className="detail-value">{selectedRequest.item_description || "—"}</span>
                  </div>
                  <div className="item-detail-row">
                    <span className="detail-label">Specifications:</span>
                    <span className="detail-value">{selectedRequest.technical_specifications || "—"}</span>
                  </div>
                  <div className="item-detail-row">
                    <span className="detail-label">Quantity:</span>
                    <span className="detail-value">{selectedRequest.quantity || "—"}</span>
                  </div>
                  <div className="item-detail-row highlight">
                    <span className="detail-label">Estimated Cost:</span>
                    <span className="detail-value cost">
                      Rs. {parseFloat(selectedRequest.estimated_cost || 0).toFixed(2)}
                    </span>
                  </div>
                </div>
              )}
            </div>

            <div className="modal-section">
              <h3 className="section-title">Justification</h3>
              <div className="justification-box">
                <p>{selectedRequest.justification || "No justification provided"}</p>
              </div>
            </div>

            {isDean && action === "approve" && (
              <div className="modal-section">
                <h3 className="section-title">MPP Verification Checks</h3>
                <p className="section-desc">Please verify all items below before approving:</p>
                <div className="mpp-check-list">
                  <label className="mpp-check-item">
                    <input type="checkbox" checked={mppChecks.existsInMpp} onChange={() => handleMppCheckChange("existsInMpp")} />
                    <span>Item exists in the Master Procurement Plan (MPP)</span>
                  </label>
                  <label className="mpp-check-item">
                    <input type="checkbox" checked={mppChecks.amountWithinAllocation} onChange={() => handleMppCheckChange("amountWithinAllocation")} />
                    <span>Amount does not exceed MPP allocation</span>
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
                  disabled={(isDean && !allMppChecksConfirmed) || actionLoading}
                >
                  {actionLoading ? "Processing..." : isDean ? "Continue to Route Selection" : "Approve"}
                </Button>
              ) : (
                <Button
                  variant={action === "reject" ? "danger" : "secondary"}
                  onClick={() => handleSubmitDecision()}
                  disabled={action !== "approve" && !notes.trim() || actionLoading}
                >
                  {actionLoading ? "Processing..." : "Submit Decision"}
                </Button>
              )}
              <Button variant="secondary" onClick={() => setIsReviewModalOpen(false)} disabled={actionLoading}>
                Cancel
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {isDean && (
        <Modal
          isOpen={isApproverSelectionOpen}
          onClose={() => setIsApproverSelectionOpen(false)}
          title="Select Next Approver(s)"
        >
          {selectedRequest && (
            <div className="approver-selection-modal">
              <div className="request-summary">
                <div className="summary-row">
                  <span className="summary-label">Request ID:</span>
                  <span className="summary-value">{selectedRequest.request_id || selectedRequest.id}</span>
                </div>
                <div className="summary-row">
                  <span className="summary-label">Item:</span>
                  <span className="summary-value">
                    {selectedRequest.items && selectedRequest.items.length > 0
                      ? selectedRequest.items.map(i => i.item_name).join(", ")
                      : selectedRequest.item_name}
                  </span>
                </div>
                <div className="summary-row">
                  <span className="summary-label">Amount:</span>
                  <span className="summary-value">
                    Rs. {selectedRequest.items && selectedRequest.items.length > 0
                      ? selectedRequest.items.reduce((sum, item) => sum + parseFloat(item.estimated_cost || 0), 0).toFixed(2)
                      : parseFloat(selectedRequest.estimated_cost || 0).toFixed(2)}
                  </span>
                </div>
              </div>

              <div className="approver-selection-section">
                <h4>Select approvers for routing (optional)</h4>
                <p className="approver-selection-desc">
                  Choose who should approve this request next. If you don't select anyone, it will go directly to Supply Department.
                </p>
                <div className="approver-checkboxes">
                  {availableApprovers.registrar && (
                    <label className="approver-checkbox-item">
                      <input
                        type="checkbox"
                        checked={selectedApprovers.includes(availableApprovers.registrar.id)}
                        onChange={() => handleApproverToggle(availableApprovers.registrar.id)}
                      />
                      <span className="checkbox-label">
                        <strong>Registrar</strong>
                        <small>First level of additional approval</small>
                      </span>
                    </label>
                  )}
                  {availableApprovers.bursar && (
                    <label className="approver-checkbox-item">
                      <input
                        type="checkbox"
                        checked={selectedApprovers.includes(availableApprovers.bursar.id)}
                        onChange={() => handleApproverToggle(availableApprovers.bursar.id)}
                      />
                      <span className="checkbox-label">
                        <strong>Bursar</strong>
                        <small>Financial approval authority</small>
                      </span>
                    </label>
                  )}
                  {availableApprovers.vice_chancellor && (
                    <label className="approver-checkbox-item">
                      <input
                        type="checkbox"
                        checked={selectedApprovers.includes(availableApprovers.vice_chancellor.id)}
                        onChange={() => handleApproverToggle(availableApprovers.vice_chancellor.id)}
                      />
                      <span className="checkbox-label">
                        <strong>Vice-Chancellor</strong>
                        <small>Final executive approval</small>
                      </span>
                    </label>
                  )}
                </div>

                {selectedApprovers.length > 0 && (
                  <div className="approval-flow-preview">
                    <h5>Approval Flow:</h5>
                    <div className="flow-diagram">
                      <span className="flow-step">You (Dean)</span>
                      <span className="flow-arrow">→</span>
                      {availableApprovers.registrar && selectedApprovers.includes(availableApprovers.registrar.id) && (
                        <><span className="flow-step">Registrar</span><span className="flow-arrow">→</span></>
                      )}
                      {availableApprovers.bursar && selectedApprovers.includes(availableApprovers.bursar.id) && (
                        <><span className="flow-step">Bursar</span><span className="flow-arrow">→</span></>
                      )}
                      {availableApprovers.vice_chancellor && selectedApprovers.includes(availableApprovers.vice_chancellor.id) && (
                        <><span className="flow-step">Vice-Chancellor</span><span className="flow-arrow">→</span></>
                      )}
                      <span className="flow-step flow-final">Supply Department</span>
                    </div>
                  </div>
                )}
              </div>

              <TextArea
                label="Routing Notes (Optional)"
                value={approverNotes}
                onChange={(e) => setApproverNotes(e.target.value)}
                placeholder="Add any notes for the next approvers..."
              />

              <div className="modal-actions">
                <Button variant="success" onClick={handleSubmitApproverSelection} disabled={approverLoading}>
                  {approverLoading ? "Processing..." : "Approve & Route"}
                </Button>
                <Button variant="secondary" onClick={() => setIsApproverSelectionOpen(false)} disabled={approverLoading}>
                  Cancel
                </Button>
              </div>
            </div>
          )}
        </Modal>
      )}
    </div>
  );
}