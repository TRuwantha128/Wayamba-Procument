import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import api from "../api/client";
import { adminEndpoints } from "../api/adminEndpoints";
import Card from "../components/Card";
import Input from "../components/Input";
import Select from "../components/Select";
import TextArea from "../components/TextArea";
import Button from "../components/Button";
import Alert from "../components/Alert";
import "./RequestSubmission.css";
import SearchableSelect from "../components/SearchableSelect";
import AttachmentUpload from "../components/AttachmentUpload";
import { uploadAllAttachments } from "../api/attachmentEndpoints";
import { PERM, hasPerm } from "../utils/permissions";
import BudgetNotice from "../components/BudgetNotice";
// ── helpers ─────────────────────────────────────────────────────────────────

// Stored verbatim so "the requester has no department" is a recorded answer
// rather than an empty column that reads as missing data downstream.
const NO_DEPARTMENT = "No Department";

const emptyItem = () => ({
  itemType:                "",
  categoryId:              "",
  item_name:               "",
  item_name_custom:        "",   // used when "Other" is selected
  isCustomItem:            false,
  item_description:        "",
  technical_specifications:"",
  specification_reference: "",
  drawing_reference:       "",
  existing_quantity:       "",
  quantity:                "",
  estimated_cost:          "",
  attachments:             [],
});

const fundingOptions = [
  { label: "MPP (Master Procurement Plan)", value: "MPP"         },
  { label: "Self-fund",                     value: "SELF_FUND"   },
  { label: "Special Fund",                  value: "SPECIAL_FUND"},
];

const ALL_ROUTING_APPROVERS = [
  { key: "registrar",       label: "REGISTRAR",       sub: "FIRST LEVEL OF ADDITIONAL APPROVAL" },
  { key: "bursar",          label: "BURSAR",           sub: "FINANCIAL APPROVAL AUTHORITY"        },
  { key: "vice_chancellor", label: "VICE-CHANCELLOR",  sub: "FINAL EXECUTIVE APPROVAL"            },
];

// ── component ────────────────────────────────────────────────────────────────

export default function RequestSubmission({ user }) {
  const navigate = useNavigate();

  const [loading,           setLoading]           = useState(false);
  const [error,             setError]             = useState("");
  const [success,           setSuccess]           = useState("");
  const [items,             setItems]             = useState([emptyItem()]);
  const [showConfirm,       setShowConfirm]       = useState(false);
  const [budgetInfo,        setBudgetInfo]        = useState(null);
  const [budgetAck,         setBudgetAck]         = useState(false);
  const [showRouting,       setShowRouting]       = useState(false);
  const [selectedApprovers, setSelectedApprovers] = useState([]);
  const [routingNotes,      setRoutingNotes]      = useState("");
  const [requestFiles,      setRequestFiles]      = useState([]);
  const [procurementMethod, setProcurementMethod] = useState("STANDARD");
  const [urgencyJustification, setUrgencyJustification] = useState("");
  const [requestDetails,    setRequestDetails]    = useState({
    funding_source:    "",
    department:        "",
    department_custom: "",
    required_date:     "",
    justification:     "",
  });

  // catalog data from backend
  const [catalog, setCatalog] = useState([]);
  const [faculties, setFaculties] = useState([]);
  const [itemTypeOptions, setItemTypeOptions] = useState([
    { label: "— Select Item Type —", value: "" },
  ]);

  useEffect(() => {
    api.get("/admin/faculties/public")
      .then((res) => setFaculties(res.data.faculties || []))
      .catch(() => {});

    adminEndpoints.getPublicCatalog()
      .then((res) => setCatalog(res.data.categories || []))
      .catch(() => {});

    adminEndpoints.getPublicItemTypes()
      .then((res) => {
        const types = res.data.types || [];
        setItemTypeOptions([
          { label: "— Select Item Type —", value: "" },
          ...types.map((t) => ({ label: t.display_name, value: t.type_key })),
        ]);
      })
      .catch(() => {});
  }, []);

  // ── derived flags ───────────────────────────────────────────────────────────
  const isICTDirector = ["DIRECTOR_ICT_KULIYAPITIYA", "DIRECTOR_ICT_MAKANDURA"].includes(user?.role);
  const isDean        = user?.role === "DEAN";
  const isRegistrar   = user?.role === "REGISTRAR";
  const isVC          = user?.role === "VICE_CHANCELLOR";

  const matchedFaculty = faculties.find((f) => f.name === user?.faculty);
  const departmentOptions = [
    { value: "__NONE__", label: "No Department" },
    ...(Array.isArray(matchedFaculty?.departments)
      ? matchedFaculty.departments.map((d) => ({ value: d.name, label: d.name }))
      : []),
    { value: "__OTHER__", label: "✏️  Other (type manually)" },
  ];

  const routingApprovers = ALL_ROUTING_APPROVERS.filter(
    ({ key }) => !(isRegistrar && key === "registrar")
  );

  // ── catalog helpers ─────────────────────────────────────────────────────────
  /**
   * Returns categories matching the selected item type.
   * A category with item_type='BOTH' appears for both IT and NON_IT.
   */
  const categoriesForType = (itemType) => {
    if (!itemType) return [];
    return catalog.filter(
      (c) => c.item_type === itemType || c.item_type === "BOTH"
    );
  };

  /** Items list for a given category id */
  const itemsForCategory = (categoryId) => {
    const cat = catalog.find((c) => String(c.id) === String(categoryId));
    return cat ? cat.items || [] : [];
  };

  // ── item field change ───────────────────────────────────────────────────────
  const handleItemChange = (index, e) => {
  const { name, value } = e.target;
  setItems((prev) =>
    prev.map((item, i) => {
      if (i === index) {
        let updated = { ...item, [name]: value };

        if (name === "itemType") {
          updated = {
            ...updated,
            categoryId:       "",
            item_name:        "",
            item_name_custom: "",
            isCustomItem:     false,
          };
        }

        if (name === "categoryId") {
          updated = {
            ...updated,
            item_name:        "",
            item_name_custom: "",
            isCustomItem:     false,
          };
        }

        if (name === "item_name") {
          if (value === "__OTHER__") {
            updated = { ...updated, isCustomItem: true, item_name: "__OTHER__", item_name_custom: "" };
          } else {
            updated = { ...updated, isCustomItem: false, item_name_custom: "" };
          }
        }

        return updated;
      }

      // Item #1's Item Type governs all other items — keep them in sync
      if (index === 0 && name === "itemType" && i !== 0) {
        return {
          ...item,
          itemType:         value,
          categoryId:       "",
          item_name:        "",
          item_name_custom: "",
          isCustomItem:     false,
        };
      }

      return item;
    })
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

  // The urgent track is part of being able to submit at all — anyone who can
  // raise a request can choose it. Whether an urgent route actually exists for
  // them is an admin configuration question, answered server-side at routing.
  const canUseUrgent = hasPerm(user, PERM.SUBMIT_REQUESTS);
  const isUrgent = canUseUrgent && procurementMethod === "URGENT_SQ";

  const getFinalDepartment = () => {
    if (requestDetails.department === "__NONE__") return NO_DEPARTMENT;
    if (requestDetails.department === "__OTHER__") return requestDetails.department_custom.trim();
    return requestDetails.department;
  };

  const addItem = () =>
  setItems((prev) => [
    ...prev,
    { ...emptyItem(), itemType: prev[0]?.itemType || "" },
  ]);
  const removeItem = (index) => {
    if (items.length === 1) return;
    setItems((prev) => prev.filter((_, i) => i !== index));
  };

  // ── submit flow ─────────────────────────────────────────────────────────────
  const handleSubmitClick = (e) => {
    e.preventDefault();

    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (!it.itemType) {
  setError(`Item Type is required for Item #${i + 1}`);
  return;
}
      const finalName = it.isCustomItem ? it.item_name_custom.trim() : it.item_name.trim();
      if (!finalName) {
        setError(`Item Name is required for Item #${i + 1}`);
        return;
      }
    }

    const today = new Date().toISOString().split("T")[0];
    if (requestDetails.required_date < today) {
      setError("Required date must be today or a future date.");
      return;
    }

    setError("");
    setBudgetAck(false);
    setShowConfirm(true);
  };

  const handleConfirmedSubmit = () => {
    setShowConfirm(false);
    doSubmit([]);
  };

  const doSubmit = async (approverRoles) => {
    if (isUrgent && !urgencyJustification.trim()) {
      setError("Please explain why this purchase needs the urgent single-quotation route");
      setShowConfirm(false);
      setShowRouting(false);
      return;
    }

    setShowRouting(false);
    setLoading(true);
    try {
      const payload = {
        funding_source: requestDetails.funding_source,
        department:     getFinalDepartment(),
        procurement_method:    canUseUrgent ? procurementMethod : "STANDARD",
        urgency_justification: canUseUrgent && procurementMethod === "URGENT_SQ"
          ? urgencyJustification.trim()
          : null,
        required_date:  requestDetails.required_date,
        justification:  requestDetails.justification,
        faculty:        user.faculty,
        approver_roles: approverRoles,
        budget_override: !!(budgetInfo?.over && budgetAck),
        items: items.map((item) => ({
          item_name:               (item.isCustomItem ? item.item_name_custom : item.item_name).trim(),
          item_description:        item.item_description.trim(),
          technical_specifications: item.itemType === "NON_IT" ? "" : item.technical_specifications.trim(),
          specification_reference: item.specification_reference.trim(),
          drawing_reference:       item.drawing_reference.trim(),
          existing_quantity:       parseInt(item.existing_quantity || 0, 10),
          item_type:               item.itemType,
          quantity:                parseInt(item.quantity, 10),
          estimated_cost:          parseFloat(item.estimated_cost),
        })),
      };

      const response = await api.post("/requests", payload);
      const newId = response.data.id || response.data.request_id;

      // The request has to exist before its documents can be attached, so the
      // files are uploaded in a second step. If that step fails the request is
      // still saved — say so instead of showing a plain submit error.
      let uploadWarning = "";
      const hasFiles =
        requestFiles.length > 0 || items.some((item) => item.attachments.length > 0);

      if (hasFiles) {
        try {
          await uploadAllAttachments(
            response.data.id,
            items.map((item) => item.attachments),
            requestFiles
          );
        } catch (uploadErr) {
          uploadWarning =
            " However, some documents could not be uploaded: " +
            (uploadErr.response?.data?.message || uploadErr.message || "upload failed") +
            ". You can add them again from the request page.";
        }
      }

      setSuccess(
        `Request submitted successfully! Request ID: ${response.data.request_id || response.data.id}${uploadWarning}`
      );
      setTimeout(() => {
        navigate(`/request/${newId}`);
      }, uploadWarning ? 4000 : 1500);
    } catch (err) {
      const message = err.response?.data?.message || err.message || "Failed to submit request";
      if (err.response?.status === 409 && message.startsWith("BUDGET_EXCEEDED")) {
        setBudgetAck(false);
        setError(message.replace(/^BUDGET_EXCEEDED:\s*/, "") + " Please review the budget warning and confirm to continue.");
      } else {
        setError(message);
      }
    } finally {
      setLoading(false);
    }
  };

  const toggleApprover = (key) =>
    setSelectedApprovers((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );

  const totalCost = items.reduce(
    (sum, item) => sum + (parseFloat(item.estimated_cost) || 0), 0
  );

  const totalDocs =
    requestFiles.length + items.reduce((sum, item) => sum + item.attachments.length, 0);

  // ── render ──────────────────────────────────────────────────────────────────
  return (
    <div className={`request-submission-page${isUrgent ? " is-urgent" : ""}`}>
      <h1 className="submission-page-title">Submit New Purchase Request</h1>

      <div className="request-submission">
        {error   && <Alert type="error">{error}</Alert>}
        {success && <Alert type="success">{success}</Alert>}

        {/* ══ Confirm Modal ══════════════════════════════════════════════════ */}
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
                        <div className="confirm-detail-value">{getFinalDepartment() || "No Department"}</div>
                      </div>
                    )}
                    <div
                      className="confirm-detail-cell"
                      style={
                        totalDocs === 0
                          ? { borderBottom: "none", borderRight: "none" }
                          : { borderRight: "none" }
                      }
                    >
                      <div className="confirm-detail-label">Justification</div>
                      <div className="confirm-detail-value">{requestDetails.justification}</div>
                    </div>
                    {totalDocs > 0 && (
                      <div className="confirm-detail-cell confirm-detail-cell--full confirm-detail-cell--docs">
                        <div className="confirm-detail-label">
                          Supporting Documents ({totalDocs})
                        </div>
                        <div className="confirm-docs-chips">
                          {requestFiles.map((file) => (
                            <span
                              className="confirm-doc-chip"
                              key={`req-${file.name}`}
                              title={file.name}
                            >
                              <span className="confirm-doc-chip-icon">📎</span>
                              <span className="confirm-doc-chip-name">{file.name}</span>
                              <em>General</em>
                            </span>
                          ))}
                          {items.flatMap((item, index) =>
                            item.attachments.map((file) => (
                              <span
                                className="confirm-doc-chip"
                                key={`item-${index}-${file.name}`}
                                title={file.name}
                              >
                                <span className="confirm-doc-chip-icon">📎</span>
                                <span className="confirm-doc-chip-name">{file.name}</span>
                                <em>Item {index + 1}</em>
                              </span>
                            ))
                          )}
                        </div>
                      </div>
                    )}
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
                            <td>{item.isCustomItem ? item.item_name_custom : item.item_name}</td>
                            <td>
                              <span className={`type-badge ${item.itemType === "IT" ? "it" : "non-it"}`}>
  {itemTypeOptions.find((o) => o.value === item.itemType)?.label || item.itemType}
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
                          <td /><td /><td />
                          <td className="total-value">Rs. {totalCost.toFixed(2)}</td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>

              </div>

              <div className="confirm-modal-footer">
                <BudgetNotice
                  fundingSource={requestDetails.funding_source}
                  amount={totalCost}
                  showAck
                  ack={budgetAck}
                  onAck={setBudgetAck}
                  onResult={setBudgetInfo}
                />
                <p className="confirm-warning-text">Are you sure you want to submit this request?</p>
                <div className="confirm-actions">
                  <button className="btn-confirm-yes" onClick={handleConfirmedSubmit} disabled={loading || !!(budgetInfo?.over && !budgetAck)}>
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

        {/* ══ Routing Modal ══════════════════════════════════════════════════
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
                    <p style={{ fontSize: "var(--fs-sm)", color: "var(--gray-500)", marginBottom: "1rem", marginTop: 0 }}>
                      Choose who should approve this request next. If you don't select anyone, it will go directly to Supply Department.
                    </p>
                    <div className="routing-approver-list">
                      {routingApprovers.map(({ key, label, sub }) => (
                        <div
                          key={key}
                          className={`routing-approver-item${selectedApprovers.includes(key) ? " selected" : ""}`}
                          onClick={() => toggleApprover(key)}
                        >
                          <input type="checkbox" readOnly checked={selectedApprovers.includes(key)} />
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
                  <button className="btn-confirm-yes" onClick={() => doSubmit(selectedApprovers)} disabled={loading}>
                    APPROVE & ROUTE
                  </button>
                  <button className="btn-confirm-no" onClick={() => setShowRouting(false)} disabled={loading}>
                    CANCEL
                  </button>
                </div>
              </div>
            </div>
          </div>
        )} */}

        {/* ══ Main Form ══════════════════════════════════════════════════════ */}
        <form onSubmit={handleSubmitClick}>
          {/* Procurement track. Only rendered for accounts whose role carries
              the Urgent Procurement Track permission — everyone else submits
              on the standard track without seeing a choice they can't make. */}
          {canUseUrgent && (
            <Card>
              <div className={`track-header${isUrgent ? " is-urgent" : ""}`}>
                <h2>Procurement Method</h2>
              </div>
              <div className="card-body">
                <div className="track-options">
                  <button
                    type="button"
                    className={`track-option${procurementMethod === "STANDARD" ? " is-selected" : ""}`}
                    onClick={() => setProcurementMethod("STANDARD")}
                    disabled={loading}
                  >
                    <span className="track-option-title">Standard Procurement</span>
                    <span className="track-option-desc">
                      Follows the normal process through the Technical Evaluation Committee.
                    </span>
                  </button>

                  <button
                    type="button"
                    className={`track-option urgent${isUrgent ? " is-selected" : ""}`}
                    onClick={() => setProcurementMethod("URGENT_SQ")}
                    disabled={loading}
                  >
                    <span className="track-option-title">Urgent — Single Quotation</span>
                    <span className="track-option-desc">
                      Faster route using one quotation. Requires a justification and
                      follows the urgent approval chain set for your account.
                    </span>
                  </button>
                </div>

                {isUrgent && (
                  <div className="track-justify">
                    <TextArea
                      label="Why is this urgent? *"
                      name="urgency_justification"
                      value={urgencyJustification}
                      onChange={(e) => setUrgencyJustification(e.target.value)}
                      required
                      placeholder="Explain why the standard process cannot be used for this purchase"
                    />
                  </div>
                )}
              </div>
            </Card>
          )}

          {items.map((item, index) => {
            const cats      = categoriesForType(item.itemType);
            const catItems  = itemsForCategory(item.categoryId);
            const hasCatalog = cats.length > 0;

            return (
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

                    {/* ── Step 1: Item Type ── */}
                    <Select
  label="Item Type *"
  name="itemType"
  options={itemTypeOptions}
  value={item.itemType}
  onChange={(e) => handleItemChange(index, e)}
  required
  placeholder={false}
  disabled={index > 0 && !!items[0].itemType}
/>

                    {/* ── Step 2: Category (only if catalog has categories for this type) ── */}
                    {item.itemType && hasCatalog && (
                      <div className="catalog-step-wrapper">
                        <Select
                          label="Item Category *"
                          name="categoryId"
                          options={[
                            { label: "— Select a category —", value: "" },
                            ...cats.map((c) => ({ label: c.name, value: String(c.id) })),
                          ]}
                          value={item.categoryId}
                          onChange={(e) => handleItemChange(index, e)}
                          required
                          placeholder={false}
                        />
                      </div>
                    )}

                    {/* ── Step 3: Item Name (dropdown) ── */}
                    {item.itemType && (!hasCatalog || item.categoryId) && (
                      <>
                        {hasCatalog && catItems.length > 0 ? (
  <>
    <SearchableSelect
      label="Item Name *"
      name="item_name"
      options={[
        ...catItems.map((i) => ({ label: i.name, value: i.name })),
        { label: "✏️  Other (type manually)", value: "__OTHER__" },
      ]}
      value={item.item_name}
      onChange={(e) => handleItemChange(index, e)}
      required={!item.isCustomItem}
    />
    {item.isCustomItem && (
      <Input
        label="Specify Item Name *"
        name="item_name_custom"
        value={item.item_name_custom}
        onChange={(e) => handleItemChange(index, e)}
        required
        placeholder="Type the item name"
      />
    )}
  </>
) : (
  <Input
    label="Item Name *"
    name="item_name"
    value={item.item_name}
    onChange={(e) => handleItemChange(index, e)}
    required
    placeholder="e.g., Laptop"
  />
)}
                      </>
                    )}

                    {/* ── Rest of item fields ── */}
                    <TextArea
                      label="Item Description *"
                      name="item_description"
                      value={item.item_description}
                      onChange={(e) => handleItemChange(index, e)}
                      required
                      placeholder="Detailed description of the item"
                    />
                    {item.itemType !== "NON_IT" && (
                      <TextArea
                        label="Technical Specifications *"
                        name="technical_specifications"
                        value={item.technical_specifications}
                        onChange={(e) => handleItemChange(index, e)}
                        required
                        placeholder="Detailed technical specifications"
                      />
                    )}
                    <Input
                      label="Specification Reference"
                      name="specification_reference"
                      value={item.specification_reference}
                      onChange={(e) => handleItemChange(index, e)}
                      placeholder="e.g., WU/SPEC/2024/001"
                    />
                    <Input
                      label="Drawing Reference"
                      name="drawing_reference"
                      value={item.drawing_reference}
                      onChange={(e) => handleItemChange(index, e)}
                      placeholder="e.g., DRW-2024-001"
                    />

                    <div className="form-row">
                      <Input
                        label="Existing Quantity"
                        name="existing_quantity"
                        type="number"
                        value={item.existing_quantity}
                        onChange={(e) => handleItemChange(index, e)}
                        min="0"
                        placeholder="0"
                      />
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
                      label="Documents for this item"
                      hint="Attach the specification sheet, drawing, brochure or photo referenced above. Approvers reviewing this request will be able to open them."
                      files={item.attachments}
                      onChange={(files) => handleItemFilesChange(index, files)}
                      disabled={loading}
                    />
                  </div>
                </div>
              </Card>
            );
          })}

          <div className="add-item-row">
            <button type="button" className="add-item-btn" onClick={addItem}>
              + Add Another Item
            </button>
          </div>

          {/* ── Request Details card ── */}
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
                    placeholder={true}
                  />
                  {requestDetails.department === "__OTHER__" && (
                    <Input
                      label="Specify Department *"
                      name="department_custom"
                      value={requestDetails.department_custom}
                      onChange={handleDetailsChange}
                      required
                      placeholder="Type the department name"
                    />
                  )}
                </div>
                {!showConfirm && (
                  <BudgetNotice
                    fundingSource={requestDetails.funding_source}
                    amount={totalCost}
                    onResult={setBudgetInfo}
                  />
                )}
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
                <div
                  className="form-section-header"
                  style={{ margin: "0 -2rem 1.5rem", padding: "0.75rem 1.5rem" }}
                >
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

              <div className="form-section">
                <div
                  className="form-section-header"
                  style={{ margin: "0 -2rem 1.5rem", padding: "0.75rem 1.5rem" }}
                >
                  <h2>Supporting Documents</h2>
                </div>
                <AttachmentUpload
                  label="Documents for the whole request"
                  hint="Approval letters, existing quotations, budget confirmations or anything else that applies to the request as a whole."
                  files={requestFiles}
                  onChange={setRequestFiles}
                  disabled={loading}
                />
              </div>
            </div>
          </Card>

          <div className="form-actions">
            <Button type="submit" disabled={loading}>
              {loading
                ? "Submitting…"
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