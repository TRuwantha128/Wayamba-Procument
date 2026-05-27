import { useState, useEffect } from "react";
import api from "../api/client";
import Card from "../components/Card";
import Button from "../components/Button";
import TextArea from "../components/TextArea";
import Alert from "../components/Alert";
import Modal from "../components/Modal";
import "./SpecificationReview.css";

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

  useEffect(() => {
    loadReviews();
  }, []);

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
                <tr key={req.id}>
                  <td>
                    <span className="request-id">{req.request_id}</span>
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
                  <td>{req.department}</td>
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
                    <p>{selectedRequest.department || "N/A"}</p>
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
                  <h3 className="section-title">Items for Review</h3>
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
                            <div className="detail-row detail-inline">
                              <div>
                                <span className="detail-label">Quantity</span>
                                <span className="detail-value">{item.quantity}</span>
                              </div>
                              <div>
                                <span className="detail-label">Type</span>
                                <span className="detail-value">{item.item_type || "-"}</span>
                              </div>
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

                <div className="modal-actions">
                  <Button variant="success" onClick={handleSubmitReview} disabled={actionLoading} className="btn-approve">
                    {actionLoading ? "Approving..." : "✅ Approve Specifications"}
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
                      <p>{selectedRequest.department}</p>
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
    </div>
  );
}