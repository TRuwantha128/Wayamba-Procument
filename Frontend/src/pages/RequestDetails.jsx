import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import api from "../api/client";
import Card from "../components/Card";
import Button from "../components/Button";
import Alert from "../components/Alert";
import PurchaseRequestForm from "../components/PurchaseRequestForm";
import "./RequestDetails.css";

export default function RequestDetails({ user }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const [request, setRequest] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [feedback, setFeedback] = useState(null);
  const [feedbackLoading, setFeedbackLoading] = useState(false);
  const [rejectionReason, setRejectionReason] = useState(null);
  const [clarificationFeedback, setClarificationFeedback] = useState(null);

  useEffect(() => {
    loadRequest();
  }, [id]);

  useEffect(() => {
    if (request) {
      if (request.status === "SPEC_RETURNED_TO_REQUESTER") {
        loadFeedback();
      }
      if (request.status === "REJECTED") {
        loadRejectionReason();
      }
      if (request.status === "CLARIFICATION_REQUESTED") {
        loadRejectionReason();
        loadClarificationFeedback();
      }
    }
  }, [request]);

  const loadRequest = async () => {
    try {
      const response = await api.get(`/requests/${id}`);
      const data = response.data.data || response.data;
      setRequest(data);
    } catch (err) {
      setError("Failed to load request details");
    } finally {
      setLoading(false);
    }
  };

  const loadFeedback = async () => {
    setFeedbackLoading(true);
    try {
      const response = await api.get(`/specifications/${id}/feedback`);
      const feedbackData = response.data.data || response.data;
      if (feedbackData) setFeedback(feedbackData);
    } catch (err) {
    } finally {
      setFeedbackLoading(false);
    }
  };

  const loadClarificationFeedback = async () => {
    try {
      const response = await api.get(`/specifications/${id}/feedback`);
      const feedbackData = response.data.data || response.data;
      if (feedbackData) setClarificationFeedback(feedbackData);
    } catch (err) {
    }
  };
const handleDecision = async (decision) => {
  try {
    await api.post(`/approvals/${id}/decision`, { decision, notes: "" });
    loadRequest();
  } catch (err) {
    setError(err.response?.data?.message || "Action failed");
  }
};

const handleTypeDecision = async (decision) => {
  try {
    await api.post(`/approvals/${id}/decision-type`, {
      decision,
      itemType: request.approval_item_type,
      comments: "",
    });
    loadRequest();
  } catch (err) {
    setError(err.response?.data?.message || "Action failed");
  }
};
  const loadRejectionReason = async () => {
    try {
      const response = await api.get(`/approvals/${id}/rejection-reason`);
      const rejectionData = response.data.data || response.data;
      if (rejectionData) setRejectionReason(rejectionData);
    } catch (err) {
    }
  };

  if (loading) return <div className="loading-state">Loading request...</div>;
  if (error && !request) return <Alert type="error">{error}</Alert>;
  if (!request) return <Alert type="error">Request not found</Alert>;

  const getStatusColor = (status) => {
    const colors = {
      SUBMITTED: "#3498db",
      SPEC_CHECKING: "#f39c12",
      SPEC_CHECKED: "#3498db",
      SPEC_REWORK_REQUESTED: "#f39c12",
      SPEC_RETURNED_TO_REQUESTER: "#8e44ad",
      APPROVAL_PENDING: "#f39c12",
      APPROVED: "#27ae60",
      REJECTED: "#e74c3c",
      CLARIFICATION_REQUESTED: "#f39c12",
      IN_PROCUREMENT: "#3498db",
      COMPLETED: "#27ae60",
    };
    return colors[status] || "#7f8c8d";
  };

  const items =
    request.items && request.items.length > 0
      ? request.items
      : [
          {
            item_name: request.item_name,
            quantity: request.quantity,
            estimated_cost: request.estimated_cost,
            item_description: request.item_description,
            technical_specifications: request.technical_specifications,
          },
        ];

// AFTER
const requestData = {
  requestId: request.request_id || request.id,
  requestedBy: request.requested_by_name,
  faculty: request.faculty,
  department: request.department,
  fundingSource: request.funding_source,
  submittedDate: request.created_at,
  requiredDate: request.required_date,
  justification: request.justification,
  items: items,
};

  return (
    <div className="request-details-page">
      <h1 className="details-page-title">Request Details</h1>
      <div className="request-details">

        {error && <Alert type="error">{error}</Alert>}
        {success && <Alert type="success">{success}</Alert>}

        {/* Request Info + Justification */}
        <Card className="info-card">
          <div className="section-header">
            <h2>Request Information</h2>
          </div>
          <div className="section-body">
            <div className="info-col">
              <div className="detail-row">
                <div className="detail-label">Request ID</div>
                <div className="detail-value">{request.request_id || request.id}</div>
              </div>
              <div className="detail-row">
                <div className="detail-label">Status</div>
                <div className="detail-value">
                  <span
                    className="badge"
                    style={{ backgroundColor: getStatusColor(request.status), color: "white" }}
                  >
                    {request.status}
                  </span>
                </div>
              </div>
              <div className="detail-row">
                <div className="detail-label">Submitted By</div>
                <div className="detail-value">{request.requested_by_name}</div>
              </div>
              <div className="detail-row">
                <div className="detail-label">Department</div>
                <div className="detail-value">{request.department}</div>
              </div>
              <div className="detail-row">
                <div className="detail-label">Submitted Date</div>
                <div className="detail-value">
                  {new Date(request.created_at).toLocaleDateString()}
                </div>
              </div>
              <div className="detail-row">
                <div className="detail-label">Funding Source</div>
                <div className="detail-value">{request.funding_source}</div>
              </div>
              <div className="detail-row">
                <div className="detail-label">Required Date</div>
                <div className="detail-value">
                  {new Date(request.required_date).toLocaleDateString()}
                </div>
              </div>
            </div>

            <div className="info-col">
              <div className="info-col-label">Justification</div>
              <p style={{ color: "#334155", lineHeight: 1.7, fontSize: "0.92rem", margin: 0 }}>
                {request.justification}
              </p>
            </div>
          </div>
        </Card>

        {/* Items Table */}
        <Card>
          <div className="section-header">
            <h2>Items</h2>
          </div>
          <div className="detail-section">
            <table className="items-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Item Name</th>
                  <th>Quantity</th>
                  <th>Estimated Cost</th>
                  <th>Item Type</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item, index) => (
                  <tr key={index}>
                    <td>{index + 1}</td>
                    <td>{item.item_name}</td>
                    <td>{item.quantity}</td>
                    <td>Rs.{parseFloat(item.estimated_cost).toFixed(2)}</td>
                    <td>{item.item_type || "-"}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan="3" style={{ textAlign: "right", fontWeight: "600" }}>Total</td>
                  <td style={{ fontWeight: "600" }}>
                    Rs.{items.reduce((sum, item) => sum + parseFloat(item.estimated_cost || 0), 0).toFixed(2)}
                  </td>
                  <td></td>
                </tr>
              </tfoot>
            </table>
          </div>
        </Card>

        {/* Item Description & Specs */}
        {items.map((item, index) => (
          <Card key={index}>
            <div className="section-header">
              <h2>
                {items.length > 1
                  ? `Item #${index + 1} — ${item.item_name}`
                  : "Item Description & Specifications"}
              </h2>
            </div>
            <div className="section-body">
              <div className="detail-row">
                <div className="detail-label">Description</div>
                <div className="detail-value" style={{ textAlign: "left", maxWidth: "70%" }}>
                  {item.item_description || "-"}
                </div>
              </div>
              <div className="detail-row">
                <div className="detail-label">Technical Specifications</div>
                <div className="detail-value" style={{ textAlign: "left", maxWidth: "70%" }}>
                  {item.technical_specifications || "-"}
                </div>
              </div>
            </div>
          </Card>
        ))}

        {/* Rejection Reason */}
        {request.status === "REJECTED" && rejectionReason && (
          <Card className="rejection-card">
            <div className="section-header">
              <h2>❌ Request Rejected</h2>
            </div>
            <div className="section-body-padded">
              <div className="rejection-banner">
                <div className="rejection-banner-header">
                  <div className="rejection-meta">
                    From: <span className="rejection-from">{rejectionReason.approver_name || "Approving Authority"}</span>
                  </div>
                  <div className="rejection-meta">
                    Date: <span>{new Date(rejectionReason.decided_at).toLocaleDateString()}</span>
                  </div>
                </div>
                <div className="rejection-body">
                  <div className="rejection-block-label">Rejection Reason</div>
                  <div className="rejection-text-box">
                    {rejectionReason.comments || "No reason provided"}
                  </div>
                </div>
              </div>
            </div>
          </Card>
        )}

        {/* Feedback from Director ICT (SPEC_RETURNED) */}
        {feedback && request.status === "SPEC_RETURNED_TO_REQUESTER" && (
          <Card className="feedback-card">
            <div className="section-header">
              <h2>📝 Feedback from Director ICT</h2>
            </div>
            <div className="section-body-padded">
              <div className="feedback-banner">
                <div className="feedback-banner-header">
                  <div className="feedback-meta">
                    From: <span>{feedback.checker_name || "Director ICT"}</span>
                  </div>
                  <div className="feedback-meta">
                    Date: <span>{new Date(feedback.created_at).toLocaleDateString()}</span>
                  </div>
                </div>
                <div className="feedback-body">
                  <div>
                    <div className="feedback-block-label">General Feedback</div>
                    <div className="feedback-text-box">
                      {feedback.feedback_notes || "No general feedback provided."}
                    </div>
                  </div>
                  {feedback.requested_changes &&
                    Object.keys(feedback.requested_changes).length > 0 && (
                      <div>
                        <div className="feedback-block-label">Changes Required by Item</div>
                        {Object.entries(feedback.requested_changes).map(([itemIndex, change]) => (
                          <div key={itemIndex} className="feedback-item-change">
                            <div className="feedback-item-label">Item #{parseInt(itemIndex) + 1}</div>
                            <p className="feedback-item-text">{change}</p>
                          </div>
                        ))}
                      </div>
                    )}
                </div>
              </div>
            </div>
          </Card>
        )}

        {/* Clarification Request (from Dean/Approvers) */}
        {request.status === "CLARIFICATION_REQUESTED" && (
          <Card className="clarification-card">
            <div className="section-header">
              <h2>❓ Clarification Required</h2>
            </div>
            <div className="section-body-padded">
              {/* Dean's clarification note */}
              {rejectionReason && (
                <div className="clarification-banner" style={{ marginBottom: clarificationFeedback ? "1.25rem" : 0 }}>
                  <div className="clarification-banner-header">
                    <div className="clarification-meta">
                      From: <span className="clarification-from">{rejectionReason.approver_name || "Approving Authority"}</span>
                    </div>
                    <div className="clarification-meta">
                      Date: <span>{new Date(rejectionReason.decided_at).toLocaleDateString()}</span>
                    </div>
                  </div>
                  <div className="clarification-body">
                    <div className="clarification-block-label">What's Needed</div>
                    <div className="clarification-text-box">
                      {rejectionReason.comments || "Please provide clarification"}
                    </div>
                  </div>
                </div>
              )}

              {/* Director ICT's feedback (if any) */}
              {clarificationFeedback && (
                <div style={{ marginTop: "1.25rem" }}>
                  <div className="feedback-block-label" style={{ marginBottom: "0.75rem" }}>
                    📝 Director ICT Notes
                  </div>
                  <div className="feedback-banner">
                    <div className="feedback-banner-header">
                      <div className="feedback-meta">
                        From: <span>{clarificationFeedback.checker_name || "Director ICT"}</span>
                      </div>
                      <div className="feedback-meta">
                        Date: <span>{new Date(clarificationFeedback.created_at).toLocaleDateString()}</span>
                      </div>
                    </div>
                    <div className="feedback-body">
                      {clarificationFeedback.feedback_notes && (
                        <div>
                          <div className="feedback-block-label">General Feedback</div>
                          <div className="feedback-text-box">{clarificationFeedback.feedback_notes}</div>
                        </div>
                      )}
                      {clarificationFeedback.requested_changes &&
                        Object.keys(clarificationFeedback.requested_changes).length > 0 && (
                          <div>
                            <div className="feedback-block-label">Changes Required by Item</div>
                            {Object.entries(clarificationFeedback.requested_changes).map(([itemIndex, change]) => (
                              <div key={itemIndex} className="feedback-item-change">
                                <div className="feedback-item-label">Item #{parseInt(itemIndex) + 1}</div>
                                <p className="feedback-item-text">{change}</p>
                              </div>
                            ))}
                          </div>
                        )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </Card>
        )}

        {/* Action Required - SPEC_RETURNED */}
        {request.status === "SPEC_RETURNED_TO_REQUESTER" &&
          user?.role === "REQUESTING_OFFICER" && (
            <Card className="action-required-card">
              <div className="section-header">
                <h2>📋 Action Required</h2>
              </div>
              <div className="section-body-padded">
                <p>
                  Director ICT has requested changes to your request. Please review
                  the feedback above, make the necessary changes, and resubmit.
                </p>
                <Button variant="primary" onClick={() => navigate(`/request/${id}/modify`)}>
                  ✏️ Make Changes & Resubmit
                </Button>
              </div>
            </Card>
          )}

        {/* Action Required - CLARIFICATION_REQUESTED */}
        {request.status === "CLARIFICATION_REQUESTED" &&
          user?.role === "REQUESTING_OFFICER" && (
            <Card className="action-required-card clarification-action">
              <div className="section-header">
                <h2>📋 Action Required</h2>
              </div>
              <div className="section-body-padded">
                <p>
                  Your request needs clarification. Please review the requirements above,
                  provide the requested information, and resubmit your request.
                </p>
                <Button variant="primary" onClick={() => navigate(`/request/${id}/modify`)}>
                  ✏️ Provide Clarification & Resubmit
                </Button>
              </div>
            </Card>
          )}

        {/* Rejected */}
        {request.status === "REJECTED" && (
          <Card className="status-rejected">
            <div className="section-header">
              <h2>❌ Request Rejected</h2>
            </div>
            <div className="section-body-padded">
              <p style={{ color: "#7f8c8d" }}>
                Your request has been rejected and cannot proceed further.
                {user?.role === "REQUESTING_OFFICER" && (
                  <> Please submit a new request if you wish to proceed with this purchase.</>
                )}
              </p>
            </div>
          </Card>
        )}
        {request.status === "APPROVAL_PENDING" && request.is_active_approver && request.approval_item_type && (
  <Card className="action-required-card">
    <div className="section-header"><h2>✅ Action Required — Approval</h2></div>
    <div className="section-body-padded">
      <div style={{ display: "flex", gap: "10px" }}>
        <Button variant="success" onClick={() => handleTypeDecision("APPROVED")}>Approve</Button>
        <Button variant="danger" onClick={() => handleTypeDecision("REJECTED")}>Reject</Button>
      </div>
    </div>
  </Card>
)}

{request.status === "APPROVAL_PENDING" && request.is_active_approver && !request.approval_item_type && (
  <Card className="action-required-card">
    <div className="section-header"><h2>✅ Action Required — Approval</h2></div>
    <div className="section-body-padded">
      <div style={{ display: "flex", gap: "10px" }}>
        <Button variant="success" onClick={() => handleDecision("APPROVED")}>Approve</Button>
        <Button variant="danger" onClick={() => handleDecision("REJECTED")}>Reject</Button>
        <Button variant="warning" onClick={() => handleDecision("CLARIFICATION_REQUESTED")}>Request Clarification</Button>
      </div>
    </div>
  </Card>
)}

        {/* Status Info Cards */}
        {request.status === "APPROVAL_PENDING" && !request.is_active_approver && (
          <Card className="status-pending">
            <div className="section-header">
              <h2>⏳ Pending Administrative Approval</h2>
            </div>
            <div className="section-body-padded">
              <p style={{ color: "#7f8c8d" }}>
                Your request has been accepted and is now pending approval from
                Dean, Registrar, Bursar, and Vice Chancellor.
              </p>
            </div>
          </Card>
        )}

        {request.status === "APPROVED" && (
          <Card className="status-approved">
            <div className="section-header">
              <h2>✅ Request Approved for Procurement</h2>
            </div>
            <div className="section-body-padded">
              <p style={{ color: "#7f8c8d" }}>
                Your request has been approved and is now with the Supply Branch
                for procurement.
              </p>
            </div>
          </Card>
        )}

        {request.status === "SPEC_REWORK_REQUESTED" && (
          <Card className="status-rework">
            <div className="section-header">
              <h2>✏️ Modification Requested</h2>
            </div>
            <div className="section-body-padded">
              <p style={{ color: "#7f8c8d" }}>
                You have requested modifications. The specification checker has
                been notified and will review again.
              </p>
            </div>
          </Card>
        )}

        {/* Bottom Actions */}
        <div className="bottom-actions-row">
          <PurchaseRequestForm requestData={requestData} />
          <button className="btn-back" onClick={() => navigate("/dashboard")}>
            ← Back to Dashboard
          </button>
        </div>
      </div>
    </div>
  );
 
}