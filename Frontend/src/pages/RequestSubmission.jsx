import { useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../api/client";
import Card from "../components/Card";
import Input from "../components/Input";
import Select from "../components/Select";
import TextArea from "../components/TextArea";
import Button from "../components/Button";
import Alert from "../components/Alert";
import "./RequestSubmission.css";

const emptyItem = () => ({
  item_name: "",
  item_description: "",
  technical_specifications: "",
  quantity: "",
  estimated_cost: "",
  itemType: "",
});

const itemTypeOptions = [
  { label: "IT Equipment", value: "IT" },
  { label: "Non-IT Equipment", value: "NON_IT" },
];

const fundingOptions = [
  { label: "MPP (Master Procurement Plan)", value: "MPP" },
  { label: "Self-fund", value: "SELF_FUND" },
  { label: "Special Fund", value: "SPECIAL_FUND" },
];

const DEPARTMENTS_BY_FACULTY = {
  FAPM: [
    { value: "AGRI", label: "Agriculture" },
    { value: "PLANT", label: "Plantation Management" },
    { value: "SOIL", label: "Soil Science" },
    { value: "ADMIN", label: "Administration" },
  ],
  FAS: [
    { value: "CMIS", label: "CMIS" },
    { value: "ELEC", label: "ELEC" },
    { value: "MATHS", label: "MATH" },
    { value: "IMGT", label: "IMGT" },
  ],
  BSF: [
    { value: "ACCT", label: "Accountancy" },
    { value: "FIN", label: "Finance" },
    { value: "MGMT", label: "Management" },
    { value: "MKTG", label: "Marketing" },
    { value: "ADMIN", label: "Administration" },
  ],
  FAL: [
    { value: "LIVE", label: "Livestock" },
    { value: "FISH", label: "Fisheries" },
    { value: "NUTR", label: "Nutrition" },
    { value: "ADMIN", label: "Administration" },
  ],
  FOT: [
    { value: "CIVIL", label: "Civil Engineering" },
    { value: "ELEC", label: "Electrical Engineering" },
    { value: "MECH", label: "Mechanical Engineering" },
    { value: "ICT", label: "ICT" },
    { value: "ADMIN", label: "Administration" },
  ],
  FOM: [
    { value: "MBBS", label: "MBBS" },
    { value: "NURSING", label: "Nursing" },
    { value: "PHARM", label: "Pharmacy" },
    { value: "ADMIN", label: "Administration" },
  ],
};

const ALL_ROUTING_APPROVERS = [
  { key: "registrar", label: "REGISTRAR", sub: "FIRST LEVEL OF ADDITIONAL APPROVAL" },
  { key: "bursar", label: "BURSAR", sub: "FINANCIAL APPROVAL AUTHORITY" },
  { key: "vice_chancellor", label: "VICE-CHANCELLOR", sub: "FINAL EXECUTIVE APPROVAL" },
];

export default function RequestSubmission({ user }) {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [items, setItems] = useState([emptyItem()]);
  const [showConfirm, setShowConfirm] = useState(false);
  const [showRouting, setShowRouting] = useState(false);
  const [selectedApprovers, setSelectedApprovers] = useState([]);
  const [routingNotes, setRoutingNotes] = useState("");
  const [requestDetails, setRequestDetails] = useState({
    funding_source: "",
    department: "",
    required_date: "",
    justification: "",
  });

  const isICTDirector = [
    "DIRECTOR_ICT_KULIYAPITIYA",
    "DIRECTOR_ICT_MAKANDURA",
  ].includes(user?.role);

  const isDean = user?.role === "DEAN";
  const isRegistrar = user?.role === "REGISTRAR";
  const isVC = user?.role === "VICE_CHANCELLOR";

  const departmentOptions = DEPARTMENTS_BY_FACULTY[user?.faculty] || [];

  const routingApprovers = ALL_ROUTING_APPROVERS.filter(
    ({ key }) => !(isRegistrar && key === "registrar")
  );

  const handleItemChange = (index, e) => {
    const { name, value } = e.target;
    setItems((prev) =>
      prev.map((item, i) => (i === index ? { ...item, [name]: value } : item))
    );
  };

  const handleDetailsChange = (e) => {
    const { name, value } = e.target;
    setRequestDetails((prev) => ({ ...prev, [name]: value }));
  };

  const addItem = () => setItems((prev) => [...prev, emptyItem()]);

  const removeItem = (index) => {
    if (items.length === 1) return;
    setItems((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmitClick = (e) => {
    e.preventDefault();

    for (let i = 0; i < items.length; i++) {
      if (!items[i].itemType || !["IT", "NON_IT"].includes(items[i].itemType)) {
        setError(`Item Type is required and must be IT or NON_IT for Item #${i + 1}`);
        return;
      }
    }

    const today = new Date().toISOString().split("T")[0];
    if (requestDetails.required_date < today) {
      setError("Required date must be today or a future date.");
      return;
    }

    setError("");
    setShowConfirm(true);
  };

  const handleConfirmedSubmit = () => {
    setShowConfirm(false);
    if (isICTDirector || isDean || isRegistrar) {
      setShowRouting(true);
    } else {
      doSubmit([]);
    }
  };

  const doSubmit = async (approverRoles) => {
    setShowRouting(false);
    setLoading(true);
    try {
      const payload = {
        funding_source: requestDetails.funding_source,
        department: (isICTDirector || isDean || isRegistrar || isVC) ? "ICT" : requestDetails.department,
        required_date: requestDetails.required_date,
        justification: requestDetails.justification,
        faculty: user.faculty,
        approver_roles: approverRoles,
        items: items.map((item) => ({
          item_name: item.item_name.trim(),
          item_description: item.item_description.trim(),
          technical_specifications: item.technical_specifications.trim(),
          item_type: item.itemType,
          quantity: parseInt(item.quantity, 10),
          estimated_cost: parseFloat(item.estimated_cost),
        })),
      };

      const response = await api.post("/requests", payload);

      setSuccess(
        `Request submitted successfully! Request ID: ${response.data.request_id || response.data.id}`
      );

      setTimeout(() => {
        navigate(`/request/${response.data.id || response.data.request_id}`);
      }, 1500);
    } catch (err) {
      const errorMsg =
        err.response?.data?.message || err.message || "Failed to submit request";
      setError(errorMsg);
    } finally {
      setLoading(false);
    }
  };

  const toggleApprover = (key) => {
    setSelectedApprovers((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const totalCost = items.reduce(
    (sum, item) => sum + (parseFloat(item.estimated_cost) || 0),
    0
  );

  return (
    <div className="request-submission-page">
      <h1 className="submission-page-title">Submit New Purchase Request</h1>

      <div className="request-submission">
        {error && <Alert type="error">{error}</Alert>}
        {success && <Alert type="success">{success}</Alert>}

        {showConfirm && (
          <div className="confirm-overlay">
            <div className="confirm-modal">
              <div className="confirm-modal-header">
                <h2>📋 Review Your Request</h2>
                <p>Please confirm the details below before submitting.</p>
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
                    {!isICTDirector && !isDean && !isRegistrar && !isVC && (
                      <div className="confirm-detail-cell">
                        <div className="confirm-detail-label">Department</div>
                        <div className="confirm-detail-value">{requestDetails.department}</div>
                      </div>
                    )}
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
                <p className="confirm-warning-text">Are you sure you want to submit this request?</p>
                <div className="confirm-actions">
                  <button className="btn-confirm-yes" onClick={handleConfirmedSubmit} disabled={loading}>
                    ✓ Yes, Submit
                  </button>
                  <button className="btn-confirm-no" onClick={() => setShowConfirm(false)} disabled={loading}>
                    ← Go Back & Edit
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {showRouting && (
          <div className="confirm-overlay">
            <div className="confirm-modal">
              <div className="confirm-modal-header">
                <h2>SELECT NEXT APPROVER(S)</h2>
                <p>Choose who should approve this request before Supply Department.</p>
              </div>

              <div className="confirm-modal-body">
                <div className="confirm-block">
                  <div className="confirm-block-title">Select approvers for routing (optional)</div>
                  <div style={{ padding: "1rem" }}>
                    <p style={{ fontSize: "0.85rem", color: "#64748b", marginBottom: "1rem", marginTop: 0 }}>
                      Choose who should approve this request next. If you don't select anyone, it will go directly to Supply Department.
                    </p>
                    <div className="routing-approver-list">
                      {routingApprovers.map(({ key, label, sub }) => (
                        <div
                          key={key}
                          className={`routing-approver-item${selectedApprovers.includes(key) ? " selected" : ""}`}
                          onClick={() => toggleApprover(key)}
                        >
                          <input
                            type="checkbox"
                            readOnly
                            checked={selectedApprovers.includes(key)}
                          />
                          <div className="routing-approver-info">
                            <strong>{label}</strong>
                            <small>{sub}</small>
                          </div>
                        </div>
                      ))}
                    </div>

                    {selectedApprovers.length > 0 && (
                      <div className="routing-flow-preview">
                        <span className="flow-step">You</span>
                        {selectedApprovers.map((key) => {
                          const found = ALL_ROUTING_APPROVERS.find((a) => a.key === key);
                          return (
                            <span key={key} style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
                              <span className="flow-arrow">→</span>
                              <span className="flow-step">{found?.label}</span>
                            </span>
                          );
                        })}
                        <span className="flow-arrow">→</span>
                        <span className="flow-step flow-final">Supply Dept</span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="confirm-block">
                  <div className="confirm-block-title">Routing Notes (Optional)</div>
                  <div style={{ padding: "1rem" }}>
                    <textarea
                      className="routing-notes-textarea"
                      placeholder="Add any notes for the next approvers..."
                      value={routingNotes}
                      onChange={(e) => setRoutingNotes(e.target.value)}
                      rows={4}
                    />
                  </div>
                </div>
              </div>

              <div className="confirm-modal-footer">
                <div className="confirm-actions">
                  <button
                    className="btn-confirm-yes"
                    onClick={() => doSubmit(selectedApprovers)}
                    disabled={loading}
                  >
                    APPROVE & ROUTE
                  </button>
                  <button
                    className="btn-confirm-no"
                    onClick={() => setShowRouting(false)}
                    disabled={loading}
                  >
                    CANCEL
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
                {items.length > 1 && (
                  <button type="button" className="remove-item-btn" onClick={() => removeItem(index)}>
                    Remove
                  </button>
                )}
              </div>
              <div className="card-body">
                <div className="form-section">
                  <Input
                    label="Item Name *"
                    name="item_name"
                    value={item.item_name}
                    onChange={(e) => handleItemChange(index, e)}
                    required
                    placeholder="e.g., Laptop"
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
                    placeholder="Detailed description of the item"
                  />
                  <TextArea
                    label="Technical Specifications *"
                    name="technical_specifications"
                    value={item.technical_specifications}
                    onChange={(e) => handleItemChange(index, e)}
                    required
                    placeholder="Detailed technical specifications"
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
                </div>
              </div>
            </Card>
          ))}

          <div className="add-item-row">
            <button type="button" className="add-item-btn" onClick={addItem}>
              + Add Another Item
            </button>
          </div>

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
                  {!isICTDirector && !isDean && !isRegistrar && !isVC && (
                    <Select
                      label="Department *"
                      name="department"
                      options={departmentOptions}
                      value={requestDetails.department}
                      onChange={handleDetailsChange}
                      required
                    />
                  )}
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
                  placeholder="Explain why this purchase is necessary"
                />
              </div>
            </div>
          </Card>

          <div className="form-actions">
            <Button type="submit" disabled={loading}>
              {loading
                ? "Submitting..."
                : `Submit Request (${items.length} item${items.length > 1 ? "s" : ""})`}
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => navigate("/dashboard")}
              disabled={loading}
            >
              Cancel
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}