import { useState, useEffect, useRef } from "react";
import Card from "../components/Card";
import Button from "../components/Button";
import Alert from "../components/Alert";
import {
  getQuotationSchedule,
  saveSupplierQuotation,
  addQuotationWinner,
  removeQuotationWinner,
  downloadQuotationExcel,
  getQuotationDocumentUrl,
} from "../api/quotationEndpoints";
import { sendScheduleToTecBoard, getTecSchedule } from "../api/tecBoardEndpoints";
import "./ProcurementSchedule.css";

const emptyEntry = () => ({
  quotationReceived: false,
  submissionDate: "",
  evaluationResult: "",
});

export default function ProcurementSchedule({ user, jobId, jobNumber, jobTitle, onWinnerSelected }) {
  const [schedule, setSchedule] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [entries, setEntries] = useState({});
  const [itemPrices, setItemPrices] = useState({});
  const [files, setFiles] = useState({});
  const [filePreviews, setFilePreviews] = useState({});
  const [saving, setSaving] = useState({});
  const [downloadingExcel, setDownloadingExcel] = useState(false);
  const [successMsg, setSuccessMsg] = useState("");
  const [qtyWarning, setQtyWarning] = useState(null);
  const fileRefs = useRef({});

  const [tecSchedule, setTecSchedule] = useState(null);
  const [sendingToTec, setSendingToTec] = useState(false);
  const [sentToTec, setSentToTec] = useState(false);

  useEffect(() => {
    if (jobId) loadSchedule();
  }, [jobId]);

  const buildEntries = (suppliers) => {
    const ent = {};
    (suppliers || []).forEach((s) => {
      ent[s.id] = {
        quotationReceived: s.quotation_received || false,
        submissionDate: s.submission_date ? s.submission_date.split("T")[0] : "",
        evaluationResult: s.evaluation_result || "",
      };
    });
    return ent;
  };

  const buildItemPrices = (suppliers, items) => {
    const ip = {};
    (suppliers || []).forEach((s) => {
      ip[s.id] = {};
      (items || []).forEach((item) => {
        const existing = (s.item_prices || []).find(
          (p) => Number(p.purchase_request_id) === Number(item.id)
        );
        ip[s.id][item.id] = {
          unitPrice: existing?.unit_price ?? "",
          quantity: existing?.quantity ?? item.quantity ?? 1,
        };
      });
    });
    return ip;
  };

  const loadSchedule = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await getQuotationSchedule(jobId);
      const data = res.data;
      setSchedule(data);
      setEntries(buildEntries(data.suppliers));
      setItemPrices(buildItemPrices(data.suppliers, data.items));

      try {
        const tecRes = await getTecSchedule(jobId);
        const tecData = tecRes.data.data || tecRes.data;
        if (tecData && tecData.id && tecData.status) {
          setTecSchedule(tecData);
          setSentToTec(true);
        }
      } catch {
        setTecSchedule(null);
        setSentToTec(false);
      }
    } catch (err) {
      setError(err.response?.data?.message || "Failed to load schedule");
    } finally {
      setLoading(false);
    }
  };

  const showSuccess = (msg) => {
    setSuccessMsg(msg);
    setTimeout(() => setSuccessMsg(""), 3000);
  };

  const handleFieldChange = (supplierId, field, value) => {
    setEntries((prev) => ({
      ...prev,
      [supplierId]: { ...prev[supplierId], [field]: value },
    }));
  };

  const handleItemPriceChange = (supplierId, itemId, field, value) => {
    if (field === "quantity") {
      const item = (schedule?.items || []).find((i) => Number(i.id) === Number(itemId));
      const originalQty = item?.quantity ?? 1;
      if (Number(value) !== Number(originalQty)) {
        setQtyWarning({ supplierId, itemId, originalQty, newQty: value });
      } else {
        setQtyWarning(null);
      }
    }
    setItemPrices((prev) => ({
      ...prev,
      [supplierId]: {
        ...prev[supplierId],
        [itemId]: { ...prev[supplierId]?.[itemId], [field]: value },
      },
    }));
  };

  const computeSupplierTotal = (supplierId, items) => {
    const supplierPrices = itemPrices[supplierId] || {};
    let total = 0;
    for (const item of (items || [])) {
      const ip = supplierPrices[item.id] || {};
      const unit = parseFloat(ip.unitPrice || 0);
      const qty = parseFloat(ip.quantity || item.quantity || 1);
      total += unit * qty;
    }
    return total;
  };

  const handleFileChange = (supplierId, selectedFiles) => {
    const arr = Array.from(selectedFiles);
    setFiles((prev) => ({ ...prev, [supplierId]: arr }));
    setFilePreviews((prev) => ({
      ...prev,
      [supplierId]: arr.map((f) => ({
        name: f.name,
        isImage: f.type.startsWith("image/"),
        url: f.type.startsWith("image/") ? URL.createObjectURL(f) : null,
      })),
    }));
  };

  const handleSave = async (supplierId) => {
    setSaving((prev) => ({ ...prev, [supplierId]: true }));
    setError("");
    try {
      const entry = entries[supplierId] || {};
      const supplierPrices = itemPrices[supplierId] || {};
      const items = schedule?.items || [];

      const ipPayload = items.map((item) => ({
        purchaseRequestId: item.purchase_request_id,
        unitPrice: supplierPrices[item.id]?.unitPrice || null,
        quantity: supplierPrices[item.id]?.quantity || item.quantity || 1,
      }));

      const formData = new FormData();
      formData.append("quotationReceived", entry.quotationReceived);
      if (entry.submissionDate) formData.append("submissionDate", entry.submissionDate);
      if (entry.evaluationResult) formData.append("evaluationResult", entry.evaluationResult);
      formData.append("itemPrices", JSON.stringify(ipPayload));
      (files[supplierId] || []).forEach((f) => formData.append("documents", f));

      const res = await saveSupplierQuotation(jobId, supplierId, formData);
      const saved = res.data;

      setSchedule((prev) => {
        if (!prev) return prev;
        const updatedSuppliers = prev.suppliers.map((s) =>
          Number(s.id) === Number(supplierId)
            ? {
                ...s,
                quotation_received: saved.quotation_received,
                quoted_price: saved.quoted_price,
                submission_date: saved.submission_date,
                evaluation_result: saved.evaluation_result,
                documents: saved.documents || s.documents || [],
                item_prices: saved.item_prices || s.item_prices || [],
              }
            : s
        );
        updatedSuppliers.sort((a, b) => {
          const pa = parseFloat(a.quoted_price || 0);
          const pb = parseFloat(b.quoted_price || 0);
          if (pa === 0 && pb === 0) return 0;
          if (pa === 0) return 1;
          if (pb === 0) return -1;
          return pa - pb;
        });
        return { ...prev, suppliers: updatedSuppliers };
      });

      setEntries((prev) => ({
        ...prev,
        [supplierId]: {
          quotationReceived: saved.quotation_received || false,
          submissionDate: saved.submission_date ? saved.submission_date.split("T")[0] : "",
          evaluationResult: saved.evaluation_result || "",
        },
      }));

      setFiles((prev) => ({ ...prev, [supplierId]: [] }));
      setFilePreviews((prev) => ({ ...prev, [supplierId]: [] }));
      setQtyWarning(null);
      showSuccess("Quotation saved successfully");
    } catch (err) {
      setError(err.response?.data?.message || "Failed to save quotation");
    } finally {
      setSaving((prev) => ({ ...prev, [supplierId]: false }));
    }
  };

  const handleToggleWinner = async (supplierId) => {
    setError("");
    const winnerIds = schedule?.winner_supplier_ids || [];
    const isWinner = winnerIds.includes(Number(supplierId));
    try {
      if (isWinner) {
        await removeQuotationWinner(jobId, supplierId);
        setSchedule((prev) => ({
          ...prev,
          winner_supplier_ids: prev.winner_supplier_ids.filter((id) => Number(id) !== Number(supplierId)),
        }));
        showSuccess("Supplier removed from selection");
      } else {
        await addQuotationWinner(jobId, supplierId);
        setSchedule((prev) => ({
          ...prev,
          winner_supplier_ids: [...(prev.winner_supplier_ids || []), Number(supplierId)],
        }));
        showSuccess("Supplier selected successfully");
        if (onWinnerSelected) onWinnerSelected();
      }
    } catch (err) {
      setError(err.response?.data?.message || "Failed to update selection");
    }
  };

  const handleDownloadExcel = async () => {
    setDownloadingExcel(true);
    setError("");
    try {
      const res = await downloadQuotationExcel(jobId);
      const blob = new Blob([res.data], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `procurement_schedule_${schedule?.job_number || jobId}.xlsx`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    } catch {
      setError("Failed to download Excel");
    } finally {
      setDownloadingExcel(false);
    }
  };

  const handleSendToTecBoard = async () => {
    if (!window.confirm("Send this procurement schedule to the TEC Board for technical evaluation?")) return;
    setSendingToTec(true);
    setError("");
    try {
      const res = await sendScheduleToTecBoard(jobId);
      const data = res.data.data || res.data;
      setTecSchedule({ id: data.id, status: "PENDING", sentAt: data.sentAt });
      setSentToTec(true);
      showSuccess("Schedule sent to TEC Board successfully.");
    } catch (err) {
      setError(err.response?.data?.message || "Failed to send to TEC Board");
    } finally {
      setSendingToTec(false);
    }
  };

  const getTecStatusConfig = (status) => {
    const map = {
      PENDING: { label: "⏳ Pending Decision", cls: "ps-tec-status-pill-pending" },
      APPROVED: { label: "✅ Approved", cls: "ps-tec-status-pill-approved" },
      REJECTED: { label: "❌ Rejected", cls: "ps-tec-status-pill-rejected" },
      CLARIFICATION_REQUESTED: { label: "❓ Clarification Requested", cls: "ps-tec-status-pill-clarify" },
    };
    return map[status] || { label: status, cls: "" };
  };

  const suppliers = schedule?.suppliers || [];
  const items = schedule?.items || [];
  const winnerIds = (schedule?.winner_supplier_ids || []).map(Number);

  const supplierTotals = {};
  for (const s of suppliers) {
    supplierTotals[s.id] = computeSupplierTotal(s.id, items);
  }
  const allTotals = Object.values(supplierTotals).filter((t) => t > 0);
  const lowestTotal = allTotals.length ? Math.min(...allTotals) : null;

  const allEntered = suppliers.length > 0 && suppliers.every((s) => s.quoted_price || supplierTotals[s.id] > 0);
  const hasWinner = winnerIds.length > 0;

  if (loading) {
    return (
      <div className="ps-loading">
        <div className="ps-loading-spinner" />
        <span>Loading procurement schedule...</span>
      </div>
    );
  }

  return (
    <div className="ps-page">

      <div className="ps-header-card">
        <div className="ps-header-left">
          <div className="ps-header-icon">📋</div>
          <div>
            <h1 className="ps-page-title">Procurement Schedule</h1>
            <p className="ps-page-subtitle">
              {jobNumber || schedule?.job_number}
              {(jobTitle || items.length > 0) && (
                <span> — {jobTitle || items.map((i) => i.item_name).join(", ")}</span>
              )}
            </p>
          </div>
        </div>
        <button
          className="ps-excel-btn"
          onClick={handleDownloadExcel}
          disabled={downloadingExcel}
        >
          {downloadingExcel ? (
            <><span className="ps-btn-spinner" /> Generating...</>
          ) : (
            <>⬇ Download Excel</>
          )}
        </button>
      </div>

      {error && <Alert type="error">{error}</Alert>}
      {successMsg && <Alert type="success">{successMsg}</Alert>}

      {qtyWarning && (
        <div className="ps-qty-warning">
          ⚠️ You changed a quantity from <strong>{qtyWarning.originalQty}</strong> to{" "}
          <strong>{qtyWarning.newQty}</strong>. The original requested quantity was{" "}
          <strong>{qtyWarning.originalQty}</strong>. Make sure this is intentional before saving.
        </div>
      )}

      {winnerIds.length > 0 && (
        <div className="ps-winner-banner">
          <span className="ps-winner-icon">🏆</span>
          <span>Selected Supplier(s):</span>
          {suppliers
            .filter((s) => winnerIds.includes(Number(s.id)))
            .map((s, i) => (
              <span key={s.id} className="ps-winner-name">
                {i > 0 && ", "}
                {s.name}{" "}
                <span className="ps-winner-price">
                  (Rs. {parseFloat(s.quoted_price || 0).toFixed(2)})
                </span>
              </span>
            ))}
        </div>
      )}

      {allEntered && !sentToTec && (
        <div className="ps-hint">
          ✅ All quotations entered. Suppliers sorted lowest to highest. Click{" "}
          <strong>Select as Winner</strong> to mark the best supplier(s).
        </div>
      )}

      {suppliers.map((supplier) => {
        const entry = entries[supplier.id] || emptyEntry();
        const isWinner = winnerIds.includes(Number(supplier.id));
        const total = supplierTotals[supplier.id] || 0;
        const isLowest = lowestTotal && total === lowestTotal && total > 0;
        const isSaving = saving[supplier.id];
        const newPreviews = filePreviews[supplier.id] || [];

        return (
          <div
            key={supplier.id}
            className={`ps-supplier-card ${isWinner ? "ps-card-winner" : isLowest ? "ps-card-lowest" : ""}`}
          >
            <div className="ps-supplier-header">
              <div className="ps-supplier-info">
                <div className="ps-supplier-avatar">
                  {supplier.name.charAt(0).toUpperCase()}
                </div>
                <div>
                  <div className="ps-supplier-name">{supplier.name}</div>
                  <div className="ps-supplier-email">{supplier.email}</div>
                </div>
                <div className="ps-supplier-badges">
                  {isWinner && <span className="ps-badge ps-badge-winner">🏆 Selected</span>}
                  {isLowest && !isWinner && <span className="ps-badge ps-badge-lowest">⬇ Lowest Price</span>}
                </div>
              </div>
              <div className="ps-supplier-total-block">
                <span className="ps-total-label">Total Quoted</span>
                <span className={`ps-total-value ${isWinner ? "ps-total-winner" : isLowest ? "ps-total-lowest" : ""}`}>
                  {total > 0 ? `Rs. ${total.toFixed(2)}` : "—"}
                </span>
              </div>
            </div>

            {items.length > 0 && (
              <div className="ps-table-wrap">
                <table className="ps-item-table">
                  <thead>
                    <tr>
                      <th>Item</th>
                      <th>Description</th>
                      <th>Qty</th>
                      <th>Unit Price (Rs.)</th>
<th>Total (Rs.)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((item) => {
                      const ip = itemPrices[supplier.id]?.[item.id] || {};
                      const unit = parseFloat(ip.unitPrice || 0);
                      const qty = parseFloat(ip.quantity || item.quantity || 1);
                      const rowTotal = unit * qty;
                      const qtyChanged = Number(ip.quantity) !== Number(item.quantity);
                      return (
                        <tr key={item.id}>
                          <td className="ps-item-name">{item.item_name}</td>
                          <td className="ps-item-desc">{item.item_description || "—"}</td>
                          <td>
                            <div className="ps-qty-cell">
                              <input
                                type="number"
                                className={`ps-input ps-input-sm ${qtyChanged ? "ps-input-warning" : ""}`}
                                min="1"
                                value={ip.quantity ?? item.quantity ?? 1}
                                onChange={(e) =>
                                  handleItemPriceChange(supplier.id, item.id, "quantity", e.target.value)
                                }
                                disabled={sentToTec}
                              />
                              {qtyChanged && (
                                <span className="ps-qty-changed-icon" title={`Original qty: ${item.quantity}`}>⚠️</span>
                              )}
                            </div>
                          </td>
                          <td>
                            <input
                              type="number"
                              className="ps-input ps-input-sm"
                              placeholder="0.00"
                              min="0"
                              step="0.01"
                              value={ip.unitPrice ?? ""}
                              onChange={(e) =>
                                handleItemPriceChange(supplier.id, item.id, "unitPrice", e.target.value)
                              }
                              disabled={sentToTec}
                            />
                          </td>
                          <td className="ps-item-total">
                            {rowTotal > 0 ? `Rs. ${rowTotal.toFixed(2)}` : "—"}
                          </td>
                        </tr>
                      );
                    })}
                    <tr className="ps-grand-total-row">
                      <td colSpan={4}>Grand Total</td>
                      <td className="ps-item-total">
                        {total > 0 ? `Rs. ${total.toFixed(2)}` : "—"}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            )}

            <div className="ps-details-grid">
              <label className="ps-checkbox-label">
                <input
                  type="checkbox"
                  checked={entry.quotationReceived}
                  onChange={(e) => handleFieldChange(supplier.id, "quotationReceived", e.target.checked)}
                  disabled={sentToTec}
                />
                <span>Quotation Received</span>
              </label>

              <div className="ps-field-group">
                <label className="ps-field-label">Submission Date</label>
                <input
                  type="date"
                  className="ps-input"
                  value={entry.submissionDate}
                  onChange={(e) => handleFieldChange(supplier.id, "submissionDate", e.target.value)}
                  disabled={sentToTec}
                />
              </div>

              <div className="ps-field-group ps-field-grow">
                <label className="ps-field-label">Evaluation Notes</label>
                <textarea
                  className="ps-textarea"
                  placeholder="Notes..."
                  rows={2}
                  value={entry.evaluationResult}
                  onChange={(e) => handleFieldChange(supplier.id, "evaluationResult", e.target.value)}
                  disabled={sentToTec}
                />
              </div>

              <div className="ps-field-group">
                <label className="ps-field-label">Documents</label>
                <input
                  type="file"
                  ref={(el) => (fileRefs.current[supplier.id] = el)}
                  accept=".pdf,.jpg,.jpeg,.png"
                  multiple
                  style={{ display: "none" }}
                  onChange={(e) => handleFileChange(supplier.id, e.target.files)}
                  disabled={sentToTec}
                />
                <button
                  type="button"
                  className="ps-attach-btn"
                  onClick={() => fileRefs.current[supplier.id]?.click()}
                  disabled={sentToTec}
                >
                  📎 Attach PDF/Photo
                </button>
                {newPreviews.length > 0 && (
                  <div className="ps-doc-list">
                    {newPreviews.map((d, i) => (
                      <div key={i} className="ps-doc-chip">
                        {d.isImage ? "🖼" : "📄"}{" "}
                        {d.name.length > 14 ? d.name.slice(0, 14) + "…" : d.name}
                      </div>
                    ))}
                  </div>
                )}
                {supplier.documents?.length > 0 && newPreviews.length === 0 && (
                  <div className="ps-doc-list">
                    {supplier.documents.map((doc) => (
                      <a
                        key={doc.id}
                        href={getQuotationDocumentUrl(doc.id)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="ps-doc-chip ps-doc-chip--saved"
                      >
                        {doc.file_type === "application/pdf" ? "📄" : "🖼"}{" "}
                        {doc.original_name?.slice(0, 14) || "doc"}
                      </a>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="ps-card-actions">
              <button
                className="ps-save-btn"
                onClick={() => handleSave(supplier.id)}
                disabled={isSaving || sentToTec}
              >
                {isSaving ? <><span className="ps-btn-spinner" /> Saving…</> : "💾 Save Quotation"}
              </button>
              {allEntered && !sentToTec && (
                <button
                  type="button"
                  className={isWinner ? "ps-deselect-btn" : "ps-select-btn"}
                  onClick={() => handleToggleWinner(supplier.id)}
                >
                  {isWinner ? "✕ Deselect" : "🏆 Select as Winner"}
                </button>
              )}
            </div>
          </div>
        );
      })}

      {suppliers.length === 0 && (
        <div className="ps-empty">
          <div className="ps-empty-icon">📭</div>
          <p>No suppliers linked to this job</p>
        </div>
      )}

      {/* ════════════════════ TEC BOARD SECTION ════════════════════ */}
      <div className="ps-tec-section">
        <div className="ps-tec-header">
          <div className="ps-tec-header-icon">🛡️</div>
          <div className="ps-tec-header-text">
            <p className="ps-tec-header-title">TEC Board Evaluation</p>
            <p className="ps-tec-header-sub">Technical Evaluation Committee review and decision</p>
          </div>
        </div>

        <div className="ps-tec-body">
          {/* Already sent — show status */}
          {sentToTec && tecSchedule ? (
            <div className="ps-tec-status-wrap">
              <div className="ps-tec-status-row">
                <span className={`ps-tec-status-pill ${getTecStatusConfig(tecSchedule.status).cls}`}>
                  {getTecStatusConfig(tecSchedule.status).label}
                </span>
                {tecSchedule.sentAt && (
                  <span className="ps-tec-sent-meta">
                    Sent {new Date(tecSchedule.sentAt).toLocaleDateString("en-GB", {
                      day: "numeric", month: "short", year: "numeric",
                    })}
                  </span>
                )}
              </div>
              {tecSchedule.notes && (
                <div className="ps-tec-notes-box">
                  <span className="ps-tec-notes-label">Notes:</span>
                  {tecSchedule.notes}
                </div>
              )}
            </div>
          ) : !hasWinner ? (
            /* No winner yet */
            <div className="ps-tec-not-ready">
              <span className="ps-tec-not-ready-icon">🔒</span>
              <span>Select a winning supplier above before sending to TEC Board.</span>
            </div>
          ) : (
            /* Winner selected — ready to send */
            <div className="ps-tec-ready">
              <div className="ps-tec-ready-info">
                <span className="ps-tec-ready-info-icon">✅</span>
                <div className="ps-tec-ready-info-text">
                  <p className="ps-tec-ready-info-title">Supplier selected — ready for TEC review</p>
                  <p className="ps-tec-ready-info-sub">
                    All TEC Board members will be notified once you send the schedule.
                  </p>
                </div>
              </div>
              <button
                className="ps-tec-send-btn"
                onClick={handleSendToTecBoard}
                disabled={sendingToTec}
              >
                {sendingToTec ? (
                  <><span className="ps-tec-send-btn-spinner" /> Sending to TEC Board...</>
                ) : (
                  <>🛡️ Send to TEC Board</>
                )}
              </button>
            </div>
          )}
        </div>
      </div>

    </div>
  );
}