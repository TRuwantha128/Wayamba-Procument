import { useState, useEffect, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import api from "../api/client";
import Card from "../components/Card";
import Button from "../components/Button";
import TextArea from "../components/TextArea";
import Alert from "../components/Alert";
import Modal from "../components/Modal";
import AttachmentList from "../components/AttachmentList";
import UrgentBadge from "../components/UrgentBadge";
import { urgentRowClass } from "../utils/urgency";
import "./SpecificationReview.css";

// One type per request — see RequestSubmission, which locks every item to the
// first item's selection. Shown once on the section header.
const requestCategory = (items = []) => {
  const types = [...new Set((items || []).map((i) => i.item_type).filter(Boolean))];
  if (types.length !== 1) return null;
  const t = types[0];
  return {
    key:   t === "IT" ? "it" : "non-it",
    label: t === "IT" ? "IT Equipment" : t === "NON_IT" ? "Non-IT Equipment" : t,
  };
};

export default function SpecificationReview({ user }) {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState("review");
  const [reviewNotes, setReviewNotes] = useState("");
  const [feedbackNotes, setFeedbackNotes] = useState("");
  const [requestedChanges, setRequestedChanges] = useState({});
  const [actionLoading, setActionLoading] = useState(false);
  const [confirmApprove, setConfirmApprove] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();

  useEffect(() => {
    loadReviews();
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
    handleReviewClick(match);
    searchParams.delete("request");
    setSearchParams(searchParams, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requests, searchParams]);


  const loadReviews = async () => {
    try {
      const response = await api.get("/requests/assigned/specification");
      let data = response.data.data || response.data;

      if (Array.isArray(data)) {
        setRequests(data);
      } else if (data && data.requests) {
        setRequests(data.requests);
      } else {
        setRequests([]);
      }
    } catch (err) {
      setError("Failed to load specification reviews");
    } finally {
      setLoading(false);
    }
  };

  const handleReviewClick = async (request) => {
    try {
      const response = await api.get(`/requests/${request.id}`);
      const detail = response.data.data || response.data;
      setSelectedRequest(detail);
      setReviewNotes("");
      setFeedbackNotes("");
      setRequestedChanges({});
      setConfirmApprove(false);
      setModalMode("review");
      setIsModalOpen(true);
    } catch (err) {
      setError("Failed to load request details");
    }
  };

  const handleSubmitReview = async () => {
    if (!selectedRequest) return;

    setActionLoading(true);
    try {
      await api.post(`/specifications/${selectedRequest.id}/approve`);
      setConfirmApprove(false);
      setIsModalOpen(false);
      setSelectedRequest(null);
      loadReviews();
    } catch (err) {
      const errorMsg = err.response?.data?.message || "Failed to approve";
      setError(errorMsg);
    } finally {
      setActionLoading(false);
    }
  };

  const handleSwitchToFeedback = () => {
    setModalMode("feedback");
  };

  const handleAddChange = (itemIndex) => {
    const newChanges = { ...requestedChanges };
    if (!newChanges[itemIndex]) {
      newChanges[itemIndex] = "";
    }
    setRequestedChanges(newChanges);
  };

  const handleChangeUpdate = (itemIndex, value) => {
    const newChanges = { ...requestedChanges };
    newChanges[itemIndex] = value;
    setRequestedChanges(newChanges);
  };

  const handleRemoveChange = (itemIndex) => {
    const newChanges = { ...requestedChanges };
    delete newChanges[itemIndex];
    setRequestedChanges(newChanges);
  };

  const handleSubmitFeedback = async () => {
    if (!selectedRequest) return;

    if (!feedbackNotes.trim()) {
      setError("Please add feedback notes");
      return;
    }

    setActionLoading(true);
    try {
      const payload = {
        feedback_notes: feedbackNotes,
        requested_changes: requestedChanges,
      };
      await api.post(`/specifications/${selectedRequest.id}/feedback`, payload);
      setIsModalOpen(false);
      setSelectedRequest(null);
      setError("");
      loadReviews();
    } catch (err) {
      const errorMsg = err.response?.data?.message || "Failed to submit feedback";
      setError(errorMsg);
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) return <div className="loading-state">Loading reviews...</div>;

  return (
    <div className="spec-review">
      <div className="page-header">
        <h1>Specification Review</h1>
      </div>

      {error && <Alert type="error">{error}</Alert>}

      {requests.length === 0 ? (
        <Card className="empty-state">
          <p>No specifications to review</p>
        </Card>
      ) : (
        <div className="table-container">
          <div className="table-header">
            <h2>Pending Specifications</h2>
            <span className="record-count">
              {requests.length} record{requests.length !== 1 ? "s" : ""}
            </span>
          </div>
          <table className="table">
            <thead>
              <tr>
                <th>Request ID</th>
                <th>Item</th>
                <th>Department</th>
                <th>Submitted By</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {requests.map((req) => (
                <tr key={req.id} className={urgentRowClass(req)}>
                  <td>
                    <span className="request-id">{req.request_id}</span>
                    <UrgentBadge request={req} />
                  </td>
                  <td>
                    {req.items && req.items.length > 0 ? (
                      <div className="items-list">
                        {req.items.map((item, index) => (
                          <div key={index} className="item-badge">
                            • {item.item_name}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <span>• {req.item_name}</span>
                    )}
                  </td>
                  <td>{req.department || "No Department"}</td>
                  <td>{req.requested_by_name}</td>
                  <td>
                    <button className="review-btn" onClick={() => handleReviewClick(req)}>
                      Review
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={`Review — ${selectedRequest?.request_id || ""}`}
      >
        {selectedRequest && (
          <div className="review-modal">
            {modalMode === "review" ? (
              <>
                <div className="spec-info">
                  <div className="info-item">
                    <strong>Request ID</strong>
                    <p>{selectedRequest.request_id || "N/A"}</p>
                  </div>
                  <div className="info-item">
                    <strong>Department</strong>
                    <p>{selectedRequest.department || "No Department"}</p>
                  </div>
                  <div className="info-item">
                    <strong>Submitted By</strong>
                    <p>
                      {selectedRequest.requested_by_name ||
                        selectedRequest.full_name ||
                        "N/A"}
                    </p>
                  </div>
                  <div className="info-item">
                    <strong>Funding Source</strong>
                    <p>{selectedRequest.funding_source || "N/A"}</p>
                  </div>
                </div>

                {selectedRequest.justification && (
                  <div className="justification-section">
                    <h3 className="section-title">Justification</h3>
                    <p className="justification-text">{selectedRequest.justification}</p>
                  </div>
                )}

                <div className="items-review-section">
                  <h3 className="section-title section-title-row">
                    <span>Items for Review</span>
                    {requestCategory(selectedRequest.items) && (
                      <span className={`item-type-chip ${requestCategory(selectedRequest.items).key}`}>
                        {requestCategory(selectedRequest.items).label}
                      </span>
                    )}
                  </h3>
                  {selectedRequest.items && selectedRequest.items.length > 0 ? (
                    <div className="items-grid">
                      {selectedRequest.items.map((item, index) => (
                        <div key={index} className="item-card">
                          <div className="item-header">
                            <div className="item-number">#{index + 1}</div>
                            <h4 className="item-name">{item.item_name}</h4>
                          </div>
                          <div className="item-details">
                            <div className="detail-row">
                              <span className="detail-label">Description</span>
                              <span className="detail-value">{item.item_description || "-"}</span>
                            </div>
                            <div className="detail-row">
                              <span className="detail-label">Specifications</span>
                              <span className="detail-value">{item.technical_specifications || "-"}</span>
                            </div>
                            <div className="detail-row">
                              <span className="detail-label">Quantity</span>
                              <span className="detail-value">{item.quantity}</span>
                            </div>
                            <div className="detail-row detail-highlight">
                              <span className="detail-label">Estimated Cost</span>
                              <span className="cost-value">
                                Rs. {parseFloat(item.estimated_cost || 0).toFixed(2)}
                              </span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="item-card">
                      <div className="item-header">
                        <div className="item-number">#1</div>
                        <h4 className="item-name">{selectedRequest.item_name}</h4>
                      </div>
                      <div className="item-details">
                        <div className="detail-row">
                          <span className="detail-label">Description</span>
                          <span className="detail-value">{selectedRequest.item_description || "-"}</span>
                        </div>
                        <div className="detail-row">
                          <span className="detail-label">Specifications</span>
                          <span className="detail-value">{selectedRequest.technical_specifications || "-"}</span>
                        </div>
                        <div className="detail-row detail-inline">
                          <div>
                            <span className="detail-label">Quantity</span>
                            <span className="detail-value">{selectedRequest.quantity}</span>
                          </div>
                        </div>
                        <div className="detail-row detail-highlight">
                          <span className="detail-label">Estimated Cost</span>
                          <span className="cost-value">
                            Rs. {parseFloat(selectedRequest.estimated_cost || 0).toFixed(2)}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <div className="items-review-section">
                  <h3 className="section-title">Supporting Documents</h3>
                  <AttachmentList
                    attachments={selectedRequest.attachment_files || []}
                    items={selectedRequest.items || []}
                    emptyText="The requester did not attach any supporting documents."
                  />
                </div>

                <div className="modal-actions">
                  <Button variant="success" onClick={() => setConfirmApprove(true)} disabled={actionLoading} className="btn-approve">
                    ✅ Approve Specifications
                  </Button>
                  <Button variant="warning" onClick={handleSwitchToFeedback} disabled={actionLoading} className="btn-feedback">
                    📝 Request Changes
                  </Button>
                  <Button variant="secondary" onClick={() => setIsModalOpen(false)} className="btn-cancel">
                    Cancel
                  </Button>
                </div>
              </>
            ) : (
              <>
                <div className="feedback-header">
                  <div className="spec-info">
                    <div className="info-item">
                      <strong>Request ID</strong>
                      <p>{selectedRequest.request_id}</p>
                    </div>
                    <div className="info-item">
                      <strong>Department</strong>
                      <p>{selectedRequest.department || "No Department"}</p>
                    </div>
                  </div>
                </div>

                <div className="feedback-input-section">
                  <h3 className="section-title">Overall Feedback</h3>
                  <p className="section-description">
                    Add feedback about what changes are needed. The requester will see this
                    feedback and make modifications accordingly.
                  </p>
                  <TextArea
                    label="Feedback Notes"
                    value={feedbackNotes}
                    onChange={(e) => setFeedbackNotes(e.target.value)}
                    placeholder="Provide general feedback about the request. What needs to be changed?"
                    required
                  />
                </div>

                {selectedRequest.items && selectedRequest.items.length > 0 && (
                  <div className="items-changes-section">
                    <h3 className="section-title">Item-Specific Changes</h3>
                    <p className="section-description">
                      Optionally specify required changes for each item:
                    </p>
                    <div className="items-changes-grid">
                      {selectedRequest.items.map((item, index) => (
                        <div key={index} className="item-change-card">
                          <div className="item-change-header">
                            <div className="item-change-number">{index + 1}</div>
                            <h4 className="item-change-title">{item.item_name}</h4>
                          </div>

                          {requestedChanges[index] !== undefined ? (
                            <div className="change-input-wrapper">
                              <textarea
                                value={requestedChanges[index]}
                                onChange={(e) => handleChangeUpdate(index, e.target.value)}
                                placeholder={`What needs to change for ${item.item_name}?`}
                                className="item-change-textarea"
                              />
                              <button type="button" onClick={() => handleRemoveChange(index)} className="btn-remove-change">
                                ✕ Remove
                              </button>
                            </div>
                          ) : (
                            <button type="button" onClick={() => handleAddChange(index)} className="btn-add-change">
                              + Add Changes
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="modal-actions modal-actions-feedback">
                  <Button variant="danger" onClick={handleSubmitFeedback} disabled={actionLoading} className="btn-submit">
                    {actionLoading ? "Submitting..." : "📤 Submit Feedback & Changes"}
                  </Button>
                  <Button variant="secondary" onClick={() => setModalMode("review")} className="btn-back">
                    ← Back to Review
                  </Button>
                </div>
              </>
            )}
          </div>
        )}
      </Modal>

      {/* Sits above the review modal (z-index 2000) rather than replacing its
          buttons, so the request stays visible behind the confirmation. */}
      {confirmApprove && selectedRequest && (
        <div className="spec-confirm-overlay" onClick={() => !actionLoading && setConfirmApprove(false)}>
          <div className="spec-confirm-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="spec-confirm-header">
              <h3>Approve Specifications</h3>
            </div>

            <div className="spec-confirm-body">
              <p className="spec-confirm-lead">
                Approve the specifications for this request?
              </p>
              <div className="spec-confirm-request">{selectedRequest.request_id}</div>
              <p className="spec-confirm-note">
                The request moves on to the next stage. This cannot be undone.
              </p>
            </div>

            <div className="spec-confirm-footer">
              <button
                type="button"
                className="spec-confirm-yes"
                onClick={handleSubmitReview}
                disabled={actionLoading}
              >
                {actionLoading ? "Approving…" : "✓ Yes, Approve"}
              </button>
              <button
                type="button"
                className="spec-confirm-no"
                onClick={() => setConfirmApprove(false)}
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