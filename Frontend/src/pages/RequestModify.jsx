import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import api from "../api/client";
import Card from "../components/Card";
import Input from "../components/Input";
import Select from "../components/Select";
import TextArea from "../components/TextArea";
import Button from "../components/Button";
import Alert from "../components/Alert";
import "./RequestSubmission.css";
import "./RequestModify.css";
import AttachmentUpload from "../components/AttachmentUpload";
import AttachmentList from "../components/AttachmentList";
import { uploadAllAttachments } from "../api/attachmentEndpoints";

const itemTypeOptions = [
  { label: "IT Equipment", value: "IT" },
  { label: "Non-IT Equipment", value: "NON_IT" },
];

const fundingOptions = [
  { label: "MPP (Master Procurement Plan)", value: "MPP" },
  { label: "Self-fund", value: "SELF_FUND" },
  { label: "Special Fund", value: "SPECIAL_FUND" },
];



const ALLOWED_STATUSES = ["SPEC_RETURNED_TO_REQUESTER", "CLARIFICATION_REQUESTED"];

export default function RequestModify({ user }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [faculties, setFaculties] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [feedback, setFeedback] = useState(null);
  const [clarificationNote, setClarificationNote] = useState(null);
  const [items, setItems] = useState([]);
  const [showConfirm, setShowConfirm] = useState(false);
  const [isClarification, setIsClarification] = useState(false);
  const [attachments, setAttachments] = useState([]);
  const [newRequestFiles, setNewRequestFiles] = useState([]);
  const [requestDetails, setRequestDetails] = useState({
    funding_source: "",
    department: "",
    required_date: "",
    justification: "",
  });

 const matchedFaculty = faculties.find((f) => f.name === user?.faculty);
  const departmentOptions = Array.isArray(matchedFaculty?.departments)
    ? matchedFaculty.departments.map((d) => ({ value: d.name, label: d.name }))
    : [];

  useEffect(() => {
  loadRequest();
  api.get("/admin/faculties/public")
    .then((res) => setFaculties(res.data.faculties || []))
    .catch(() => {});
}, [id]);

  const loadRequest = async () => {
    const [reqRes, feedbackRes, clarRes] = await Promise.allSettled([
      api.get(`/requests/${id}`),
      api.get(`/specifications/${id}/feedback`),
      api.get(`/approvals/${id}/rejection-reason`),
    ]);

    try {
      console.log("reqRes:", reqRes);
      console.log("feedbackRes:", feedbackRes);
      console.log("clarRes:", clarRes);

      if (reqRes.status === "fulfilled") {
        const data = reqRes.value.data?.data || reqRes.value.data;

        console.log("data:", data);

        if (!data) {
          setError("Failed to load request.");
          setLoading(false);
          return;
        }

        if (!ALLOWED_STATUSES.includes(data.status)) {
          setError("This request is not in a state that allows modification.");
          setLoading(false);
          return;
        }

        const isClar = data.status === "CLARIFICATION_REQUESTED";
        setIsClarification(isClar);

        setItems(
          (data.items || []).map((item) => ({
            item_name: item.item_name || "",
            item_description: item.item_description || "",
            technical_specifications: item.technical_specifications || "",
            quantity: String(item.quantity || ""),
            estimated_cost: String(item.estimated_cost || ""),
            itemType: item.item_type || "",
            attachments: [],
          }))
        );

        setAttachments(data.attachment_files || []);

        setRequestDetails({
          funding_source: data.funding_source || "",
          department: data.department || "",
          required_date: data.required_date ? data.required_date.split("T")[0] : "",
          justification: data.justification || "",
        });
      } else {
        console.error("reqRes failed:", reqRes.reason);
        setError("Failed to load request.");
        setLoading(false);
        return;
      }

      if (feedbackRes.status === "fulfilled") {
        const fb = feedbackRes.value.data?.data || feedbackRes.value.data;
        if (fb) setFeedback(fb);
      }

      if (clarRes.status === "fulfilled") {
        const clarData = clarRes.value.data?.data || clarRes.value.data;
        if (clarData) setClarificationNote(clarData);
      }

    } catch (err) {
      console.error("CATCH ERROR:", err);
      setError("Failed to load request.");
    } finally {
      setLoading(false);
    }
  };

  const handleItemChange = (index, e) => {
    const { name, value } = e.target;
    setItems((prev) =>
      prev.map((item, i) => (i === index ? { ...item, [name]: value } : item))
    );
  };

  const handleItemFilesChange = (index, files) => {
    setItems((prev) =>
      prev.map((item, i) => (i === index ? { ...item, attachments: files } : item))
    );
  };

  const handleDetailsChange = (e) => {
    const { name, value } = e.target;
    setRequestDetails((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmitClick = (e) => {
    e.preventDefault();
    setError("");

    for (let i = 0; i < items.length; i++) {
      if (!items[i].itemType || !["IT", "NON_IT"].includes(items[i].itemType)) {
        setError(`Item Type is required for Item #${i + 1}`);
        return;
      }
    }

    const today = new Date().toISOString().split("T")[0];
    if (requestDetails.required_date < today) {
      setError("Required date must be today or a future date.");
      return;
    }

    setShowConfirm(true);
  };

  const handleConfirmedSubmit = async () => {
    setShowConfirm(false);
    setSubmitting(true);
    setError("");

    try {
      const payload = {
        funding_source: requestDetails.funding_source,
        department: requestDetails.department,
        required_date: requestDetails.required_date,
        justification: requestDetails.justification,
        items: items.map((item) => ({
          item_name: item.item_name.trim(),
          item_description: item.item_description.trim(),
          technical_specifications: item.technical_specifications.trim(),
          item_type: item.itemType,
          quantity: parseInt(item.quantity, 10),
          estimated_cost: parseFloat(item.estimated_cost),
        })),
      };

      await api.put(`/requests/${id}`, payload);

      // Documents already on the request stay attached; only the newly staged
      // files need to be sent. A failure here must not read as a failed
      // resubmission, because the request itself has already been updated.
      let uploadWarning = "";
      const hasNewFiles =
        newRequestFiles.length > 0 || items.some((item) => item.attachments.length > 0);

      if (hasNewFiles) {
        try {
          await uploadAllAttachments(
            id,
            items.map((item) => item.attachments),
            newRequestFiles
          );
        } catch (uploadErr) {
          uploadWarning =
            " However, some documents could not be uploaded: " +
            (uploadErr.response?.data?.message || uploadErr.message || "upload failed") +
            ".";
        }
      }

      setSuccess(
        (isClarification
          ? "Clarification submitted successfully."
          : "Request updated and resubmitted to Director ICT for review.") + uploadWarning
      );
      setTimeout(() => navigate(`/request/${id}`), uploadWarning ? 4000 : 1500);
    } catch (err) {
      setError(err.response?.data?.message || "Failed to update request. Try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const totalCost = items.reduce(
    (sum, item) => sum + (parseFloat(item.estimated_cost) || 0),
    0
  );

  if (loading) return <div className="loading-state">Loading request...</div>;

  return (
    <div className="request-submission-page">
      <h1 className="submission-page-title">
        {isClarification ? "Provide Clarification" : "Modify Request"}
      </h1>

      <div className="request-submission">
        {error && <Alert type="error">{error}</Alert>}
        {success && <Alert type="success">{success}</Alert>}

        {/* Dean's Clarification Note */}
        {isClarification && clarificationNote && (
          <Card className="clarification-feedback-card">
            <div className="detail-section">
              <h2>❓ Clarification Required</h2>
              <div className="clarification-banner">
                <div className="clarification-banner-header">
                  <div className="clarification-meta">
                    From: <span className="clarification-from">{clarificationNote.approver_name || "Approving Authority"}</span>
                  </div>
                  <div className="clarification-meta">
                    Date: <span>{new Date(clarificationNote.decided_at).toLocaleDateString()}</span>
                  </div>
                </div>
                <div className="clarification-body">
                  <div className="clarification-block-label">What's Needed</div>
                  <div className="clarification-text-box">
                    {clarificationNote.comments || "Please provide clarification"}
                  </div>
                </div>
              </div>
            </div>
          </Card>
        )}

        {/* Director ICT Feedback */}
        {feedback && (
          <Card className="feedback-card">
            <div className="detail-section">
              <h2>📝 Director ICT Feedback — Changes Required</h2>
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
                  {feedback.feedback_notes && (
                    <div>
                      <div className="feedback-block-label">General Feedback</div>
                      <div className="feedback-text-box">{feedback.feedback_notes}</div>
                    </div>
                  )}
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

        {/* Confirm Modal */}
        {showConfirm && (
          <div className="confirm-overlay">
            <div className="confirm-modal">
              <div className="confirm-modal-header">
                <h2>📋 Review Your Request</h2>
                <p>Please confirm the details below before resubmitting.</p>
              </div>

              <div className="confirm-modal-body">
                <div className="confirm-block">
                  <div className="confirm-block-title">Request Details</div>
                  <div className="confirm-details-grid">
                    <div className="confirm-detail-cell">
                      <div className="confirm-detail-label">Funding Source</div>
                      <div className="confirm-detail-value">{requestDetails.funding_source}</div>
                    </div>
                    <div className="confirm-detail-cell">
                      <div className="confirm-detail-label">Required Date</div>
                      <div className="confirm-detail-value">
                        {new Date(requestDetails.required_date).toLocaleDateString("en-GB", {
                          year: "numeric", month: "long", day: "numeric",
                        })}
                      </div>
                    </div>
                    <div className="confirm-detail-cell" style={{ borderBottom: "none" }}>
                      <div className="confirm-detail-label">Department</div>
                      <div className="confirm-detail-value">{requestDetails.department || "No Department"}</div>
                    </div>
                    <div className="confirm-detail-cell" style={{ borderBottom: "none", borderRight: "none" }}>
                      <div className="confirm-detail-label">Justification</div>
                      <div className="confirm-detail-value">{requestDetails.justification}</div>
                    </div>
                  </div>
                </div>

                <div className="confirm-block">
                  <div className="confirm-block-title">Items ({items.length})</div>
                  <div className="confirm-table-wrap">
                    <table className="confirm-table">
                      <thead>
                        <tr>
                          <th>#</th>
                          <th>Item Name</th>
                          <th>Type</th>
                          <th>Qty</th>
                          <th style={{ textAlign: "right" }}>Cost (Rs.)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {items.map((item, index) => (
                          <tr key={index}>
                            <td>{index + 1}</td>
                            <td>{item.item_name}</td>
                            <td>
                              <span className={`type-badge ${item.itemType === "IT" ? "it" : "non-it"}`}>
                                {item.itemType === "IT" ? "IT Equipment" : "Non-IT"}
                              </span>
                            </td>
                            <td>{item.quantity}</td>
                            <td className="cost-value" style={{ textAlign: "right" }}>
                              Rs. {parseFloat(item.estimated_cost).toFixed(2)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr>
                          <td className="total-label" style={{ textAlign: "left" }}>Total</td>
                          <td></td>
                          <td></td>
                          <td></td>
                          <td className="total-value">Rs. {totalCost.toFixed(2)}</td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>
              </div>

              <div className="confirm-modal-footer">
                <p className="confirm-warning-text">Are you sure you want to resubmit this request?</p>
                <div className="confirm-actions">
                  <button className="btn-confirm-yes" onClick={handleConfirmedSubmit} disabled={submitting}>
                    {submitting ? "Submitting..." : "✓ Yes, Resubmit"}
                  </button>
                  <button className="btn-confirm-no" onClick={() => setShowConfirm(false)} disabled={submitting}>
                    ← Go Back & Edit
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmitClick}>
          {items.map((item, index) => (
            <Card key={index}>
              <div className="item-section-header">
                <h2>Item #{index + 1}</h2>
              </div>
              <div className="card-body">
                <div className="form-section">
                  <Input
                    label="Item Name *"
                    name="item_name"
                    value={item.item_name}
                    onChange={(e) => handleItemChange(index, e)}
                    required
                  />
                  <Select
                    label="Item Type *"
                    name="itemType"
                    options={itemTypeOptions}
                    value={item.itemType}
                    onChange={(e) => handleItemChange(index, e)}
                    required
                  />
                  <TextArea
                    label="Item Description *"
                    name="item_description"
                    value={item.item_description}
                    onChange={(e) => handleItemChange(index, e)}
                    required
                  />
                  <TextArea
                    label="Technical Specifications *"
                    name="technical_specifications"
                    value={item.technical_specifications}
                    onChange={(e) => handleItemChange(index, e)}
                    required
                  />
                  <div className="form-row">
                    <Input
                      label="Quantity *"
                      name="quantity"
                      type="number"
                      value={item.quantity}
                      onChange={(e) => handleItemChange(index, e)}
                      required
                      min="1"
                    />
                    <Input
                      label="Estimated Cost (Rs.) *"
                      name="estimated_cost"
                      type="number"
                      value={item.estimated_cost}
                      onChange={(e) => handleItemChange(index, e)}
                      required
                      min="0"
                      step="0.01"
                    />
                  </div>

                  <AttachmentUpload
                    label="Add documents for this item"
                    hint="Anything already attached stays on the request. Use this to add revised specifications, drawings or other files asked for above."
                    files={item.attachments}
                    onChange={(files) => handleItemFilesChange(index, files)}
                    disabled={submitting}
                  />
                </div>
              </div>
            </Card>
          ))}

          <Card>
            <div className="item-section-header">
              <h2>Request Details</h2>
            </div>
            <div className="card-body">
              <div className="form-section">
                <div className="form-row">
                  <Select
                    label="Funding Source *"
                    name="funding_source"
                    options={fundingOptions}
                    value={requestDetails.funding_source}
                    onChange={handleDetailsChange}
                    required
                  />
                  <Select
                    label="Department *"
                    name="department"
                    options={departmentOptions}
                    value={requestDetails.department}
                    onChange={handleDetailsChange}
                    required
                  />
                </div>
                <Input
                  label="Required Date *"
                  name="required_date"
                  type="date"
                  value={requestDetails.required_date}
                  onChange={handleDetailsChange}
                  required
                  min={new Date().toISOString().split("T")[0]}
                />
              </div>

              <div className="form-section">
                <div className="form-section-header" style={{ margin: "0 -2rem 1.5rem", padding: "0.75rem 1.5rem" }}>
                  <h2>Justification</h2>
                </div>
                <TextArea
                  label="Justification *"
                  name="justification"
                  value={requestDetails.justification}
                  onChange={handleDetailsChange}
                  required
                />
              </div>

              <div className="form-section">
                <div className="form-section-header" style={{ margin: "0 -2rem 1.5rem", padding: "0.75rem 1.5rem" }}>
                  <h2>Supporting Documents</h2>
                </div>

                <div style={{ marginBottom: "1.5rem" }}>
                  <AttachmentList
                    attachments={attachments}
                    items={items}
                    emptyText="No documents are attached to this request yet."
                  />
                </div>

                <AttachmentUpload
                  label="Add documents for the whole request"
                  hint="Approval letters, revised quotations or any other file that applies to the request as a whole."
                  files={newRequestFiles}
                  onChange={setNewRequestFiles}
                  disabled={submitting}
                />
              </div>
            </div>
          </Card>

          <div className="form-actions">
            <Button type="submit" disabled={submitting}>
              {submitting
                ? "Submitting..."
                : isClarification
                ? "✏️ Submit Clarification"
                : "✏️ Resubmit to Director ICT"}
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => navigate(`/request/${id}`)}
              disabled={submitting}
            >
              Cancel
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}