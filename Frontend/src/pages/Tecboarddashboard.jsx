import { useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import Alert from "../components/Alert";

import {
  getTecNotifications,
  markTecNotificationRead,
  getTecUnreadCount,
  submitTecDecision,
  getTecSchedule,
  saveItemDecisions,
  getItemDecisions,
  generateCommitteeReport,
  getCommitteeReport,
  downloadCommitteeReport,
} from "../api/tecBoardEndpoints";
import {
  getQuotationSchedule,
  getQuotationDocumentUrl,
  downloadQuotationExcel,
} from "../api/quotationEndpoints";
import "./TecBoardDashboard.css";

const DECISION_OPTIONS = [
  { value: "APPROVED", label: "✅ Approve", className: "tec-btn-approve" },
  { value: "REJECTED", label: "❌ Reject", className: "tec-btn-reject" },
  { value: "CLARIFICATION_REQUESTED", label: "❓ Request Clarification", className: "tec-btn-clarify" },
];

const ITEM_DECISION_OPTIONS = [
  { value: "", label: "— Select —" },
  { value: "RECOMMENDED", label: "✅ Recommended" },
  { value: "REJECTED", label: "❌ Rejected" },
  { value: "RECALL", label: "🔄 Recall" },
  { value: "CALL_SAMPLE", label: "🧪 Call Sample" },
  { value: "NOT_QUOTED", label: "— Not Quoted" },
];

export default function TecBoardDashboard({ user }) {
  const [searchParams] = useSearchParams();
  const urlNotifId = searchParams.get("notifId");
  const urlJobId = searchParams.get("jobId");

  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  const [selectedNotif, setSelectedNotif] = useState(null);
  const [scheduleData, setScheduleData] = useState(null);
  const [tecSchedule, setTecSchedule] = useState(null);
  const [scheduleLoading, setScheduleLoading] = useState(false);

  const [decision, setDecision] = useState("");
  const [decisionNotes, setDecisionNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [itemDecisions, setItemDecisions] = useState({});
  const [loadingItemDecisions, setLoadingItemDecisions] = useState(false);
  const [savingItemDecisions, setSavingItemDecisions] = useState(false);

  const [downloadingExcel, setDownloadingExcel] = useState(false);

  const [generatingReport, setGeneratingReport] = useState(false);
  const [reportGenerated, setReportGenerated] = useState(false);
  const [committeeReport, setCommitteeReport] = useState(null);
  const [downloadingReport, setDownloadingReport] = useState(false);

  const [reportPageFrom, setReportPageFrom] = useState("");
const [reportPageTo, setReportPageTo] = useState("");

  useEffect(() => {
    loadNotifications();
  }, []);

  const loadNotifications = async () => {
    setLoading(true);
    try {
      const [notifRes, countRes] = await Promise.all([
        getTecNotifications(),
        getTecUnreadCount(),
      ]);
      const notifData = notifRes.data.data || notifRes.data;
      const list = Array.isArray(notifData) ? notifData : [];
      setNotifications(list);
      const countData = countRes.data.data || countRes.data;
      setUnreadCount(countData.unreadCount ?? countData.count ?? 0);

      // Auto-select from URL params
      if (urlNotifId && list.length > 0) {
        const target = list.find((n) => String(n.id) === String(urlNotifId));
        if (target) {
          handleSelectNotif(target);
        }
      }
    } catch {
      setError("Failed to load notifications");
    } finally {
      setLoading(false);
    }
  };

  const showSuccess = (msg) => {
    setSuccessMsg(msg);
    setTimeout(() => setSuccessMsg(""), 3500);
  };

  const loadItemDecisions = async (scheduleId) => {
    setLoadingItemDecisions(true);
    try {
      const res = await getItemDecisions(scheduleId);
      const data = res.data.data || res.data;
      const map = {};
      for (const d of Array.isArray(data) ? data : []) {
        const key = `${d.purchaseRequestId}_${d.supplierId}`;
        map[key] = { decision: d.decision, remarks: d.remarks || "" };
      }
      setItemDecisions(map);
    } catch {
      setItemDecisions({});
    } finally {
      setLoadingItemDecisions(false);
    }
  };

  const handleSelectNotif = async (notif) => {
    setSelectedNotif(notif);
    setScheduleData(null);
    setTecSchedule(null);
    setDecision("");
    setDecisionNotes("");
    setItemDecisions({});
    setError("");
    setReportGenerated(false);
    setCommitteeReport(null);
    setScheduleLoading(true);

    try {
      if (!notif.isRead) {
        await markTecNotificationRead(notif.id);
        setNotifications((prev) =>
          prev.map((n) => (n.id === notif.id ? { ...n, isRead: true } : n))
        );
        setUnreadCount((prev) => Math.max(0, prev - 1));
      }

      const [schedRes, tecRes] = await Promise.all([
        getQuotationSchedule(notif.jobId),
        getTecSchedule(notif.jobId).catch(() => null),
      ]);

      setScheduleData(schedRes.data);

      if (tecRes) {
        const ts = tecRes.data.data || tecRes.data;
        setTecSchedule(ts);
        if (ts?.id) {
          loadItemDecisions(ts.id);
          if (ts.status !== "PENDING") {
            try {
              const repRes = await getCommitteeReport(ts.id);
              const repData = repRes.data.data || repRes.data;
              setCommitteeReport(repData.data || repData);
              setReportGenerated(true);
            } catch {
              setReportGenerated(false);
            }
          }
        }
      }
    } catch {
      setError("Failed to load schedule details");
    } finally {
      setScheduleLoading(false);
    }
  };

  const handleItemDecisionChange = (purchaseRequestId, supplierId, field, value) => {
    const key = `${purchaseRequestId}_${supplierId}`;
    setItemDecisions((prev) => ({
      ...prev,
      [key]: { ...prev[key], [field]: value },
    }));
  };

  const handleSaveItemDecisions = async () => {
    if (!tecSchedule?.id) return;
    setSavingItemDecisions(true);
    setError("");
    try {
      const decisions = [];
      for (const [key, val] of Object.entries(itemDecisions)) {
        if (!val.decision) continue;
        const [purchaseRequestId, supplierId] = key.split("_");
        decisions.push({
          purchaseRequestId: Number(purchaseRequestId),
          supplierId: Number(supplierId),
          decision: val.decision,
          remarks: val.remarks || null,
        });
      }
      await saveItemDecisions(tecSchedule.id, { decisions });
      showSuccess("Item decisions saved successfully");
    } catch (err) {
      setError(err.response?.data?.message || "Failed to save item decisions");
    } finally {
      setSavingItemDecisions(false);
    }
  };

  const handleSubmitDecision = async () => {
    if (!decision || !selectedNotif) return;
    setSubmitting(true);
    setError("");
    try {
      await handleSaveItemDecisions();
      await submitTecDecision(tecSchedule.id, {
        status: decision,
        notes: decisionNotes,
      });
      showSuccess(`Decision submitted: ${decision.replace(/_/g, " ")}`);

      const res = await getTecSchedule(selectedNotif.jobId);
      const ts = res.data.data || res.data;
      setTecSchedule(ts);

      setDecision("");
      setDecisionNotes("");
      loadNotifications();
    } catch (err) {
      setError(err.response?.data?.message || "Failed to submit decision");
    } finally {
      setSubmitting(false);
    }
  };

  const handleGenerateReport = async () => {
    if (!tecSchedule?.id) return;
    setGeneratingReport(true);
    setError("");
    try {
      const res = await generateCommitteeReport(tecSchedule.id, {
        reportPageFrom,
        reportPageTo,
      });
      const reportData = res.data.data;
      setCommitteeReport(reportData);
      setReportGenerated(true);
      showSuccess("Committee report generated successfully");
    } catch (err) {
      setError(err.response?.data?.message || "Failed to generate report");
    } finally {
      setGeneratingReport(false);
    }
  };

  const handleDownloadReport = async () => {
    if (!tecSchedule?.id) return;
    setDownloadingReport(true);
    setError("");
    try {
      const res = await downloadCommitteeReport(tecSchedule.id);
      const blob = new Blob([res.data], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `committee-report-${selectedNotif?.jobNumber || tecSchedule.id}.xlsx`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
      showSuccess("Report downloaded successfully");
    } catch {
      setError("Failed to download report");
    } finally {
      setDownloadingReport(false);
    }
  };

  const handleDownloadExcel = async () => {
    if (!selectedNotif?.jobId) return;
    setDownloadingExcel(true);
    setError("");
    try {
      const res = await downloadQuotationExcel(selectedNotif.jobId);
      const blob = new Blob([res.data], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `procurement_schedule_${selectedNotif.jobNumber || selectedNotif.jobId}.xlsx`;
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

  const formatDate = (d) => {
    if (!d) return "—";
    return new Date(d).toLocaleDateString("en-GB", {
      day: "2-digit", month: "short", year: "numeric",
    });
  };

  const getStatusBadge = (status) => {
    const map = {
      PENDING: { label: "Pending", cls: "tec-badge-pending" },
      APPROVED: { label: "Approved", cls: "tec-badge-approved" },
      REJECTED: { label: "Rejected", cls: "tec-badge-rejected" },
      CLARIFICATION_REQUESTED: { label: "Clarification Needed", cls: "tec-badge-clarify" },
    };
    return map[status] || { label: status, cls: "tec-badge-pending" };
  };

  const suppliers = scheduleData?.suppliers || [];
  const items = scheduleData?.items || [];
  const winnerIds = (scheduleData?.winner_supplier_ids || []).map(Number);

  return (
    <div className="tec-page">
      <div className="tec-page-header">
        <div className="tec-header-icon">🛡️</div>
        <div>
          <h1 className="tec-page-title">TEC Board Dashboard</h1>
          <p className="tec-page-sub">Technical Evaluation Committee — Review procurement schedules</p>
        </div>
        {unreadCount > 0 && (
          <div className="tec-unread-pill">{unreadCount} new</div>
        )}
      </div>

      {error && <Alert type="error" onClose={() => setError("")}>{error}</Alert>}
      {successMsg && <Alert type="success" onClose={() => setSuccessMsg("")}>{successMsg}</Alert>}

      {/* ── Full-width detail view (no left panel) ── */}
      {loading ? (
        <div className="tec-loading-center">
          <div className="tec-spinner" />
          <span>Loading...</span>
        </div>
      ) : !selectedNotif ? (
        <div className="tec-select-hint">
          <div className="tec-hint-icon">👈</div>
          <p>Go to <strong>My Work</strong> and select a schedule to review</p>
        </div>
      ) : scheduleLoading ? (
        <div className="tec-loading-center">
          <div className="tec-spinner" />
          <span>Loading schedule...</span>
        </div>
      ) : (
        <div className="tec-detail-view">

          <div className="tec-detail-header">
            <div>
              <div className="tec-detail-job">{selectedNotif.jobNumber}</div>
              <div className="tec-detail-meta">
                Sent {formatDate(selectedNotif.sentAt)} by {selectedNotif.sentBy}
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", flexWrap: "wrap" }}>
              {tecSchedule && (
                <span className={`tec-badge ${getStatusBadge(tecSchedule.status).cls}`}>
                  {getStatusBadge(tecSchedule.status).label}
                </span>
              )}
              <button
                className="tec-excel-btn"
                onClick={handleDownloadExcel}
                disabled={downloadingExcel}
                title="Download procurement schedule as Excel"
              >
                {downloadingExcel ? "⏳ Downloading..." : "⬇ Download Excel"}
              </button>
            </div>
          </div>

          {items.length > 0 && (
            <div className="tec-section">
              <div className="tec-section-title">📦 Items in this Procurement</div>
              <div className="tec-items-grid">
                {items.map((item) => (
                  <div key={item.id} className="tec-item-chip">
                    <div className="tec-item-name">{item.item_name}</div>
                    {item.item_description && (
                      <div className="tec-item-desc">{item.item_description}</div>
                    )}
                    <div className="tec-item-qty">Qty: {item.quantity}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {suppliers.length > 0 && (
            <div className="tec-section">
              <div className="tec-section-title">🏢 Supplier Quotations</div>
              <div className="tec-schedule-table-wrap">
                <table className="tec-schedule-table">
                  <thead>
                    <tr>
                      <th>Supplier</th>
                      {items.map((item) => (
                        <th key={item.id}>{item.item_name}</th>
                      ))}
                      <th>Total</th>
                      <th>Received</th>
                      <th>Date</th>
                      <th>Notes</th>
                      <th>Documents</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {suppliers.map((sup) => {
                      const isWinner = winnerIds.includes(Number(sup.id));
                      const total = parseFloat(sup.quoted_price || 0);
                      const docs = sup.documents || [];
                      return (
                        <tr key={sup.id} className={isWinner ? "tec-row-winner" : ""}>
                          <td>
                            <div className="tec-sup-name">{sup.name}</div>
                            <div className="tec-sup-email">{sup.email}</div>
                            {isWinner && <span className="tec-winner-tag">🏆 Selected</span>}
                          </td>
                          {items.map((item) => {
                            const ip = (sup.item_prices || []).find(
                              (p) => Number(p.purchase_request_id) === Number(item.id)
                            );
                            return (
                              <td key={item.id} className="tec-price-cell">
                                {ip?.unit_price
                                  ? `Rs. ${parseFloat(ip.unit_price).toFixed(2)}`
                                  : "—"}
                                {ip?.quantity && (
                                  <div className="tec-qty-note">×{ip.quantity}</div>
                                )}
                              </td>
                            );
                          })}
                          <td className="tec-total-cell">
                            {total > 0 ? `Rs. ${total.toFixed(2)}` : "—"}
                          </td>
                          <td className="tec-center">
                            {sup.quotation_received ? "✅" : "❌"}
                          </td>
                          <td className="tec-date-cell">{formatDate(sup.submission_date)}</td>
                          <td className="tec-notes-cell">{sup.evaluation_result || "—"}</td>
                          <td className="tec-docs-cell">
                            {docs.length === 0 ? (
                              <span className="tec-no-docs">—</span>
                            ) : (
                              <div className="tec-doc-links">
                                {docs.map((doc) => (
                                  <a
                                    key={doc.id}
                                    href={getQuotationDocumentUrl(doc.id)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="tec-doc-link"
                                    title={doc.original_name}
                                  >
                                    {doc.file_type === "application/pdf" ? "📄" : "🖼"}{" "}
                                    {doc.original_name?.length > 12
                                      ? doc.original_name.slice(0, 12) + "…"
                                      : doc.original_name || "file"}
                                  </a>
                                ))}
                              </div>
                            )}
                          </td>
                          <td>
                            {(() => {
                              const supDecisions = items.map((item) => {
                                const key = `${item.purchase_request_id}_${sup.id}`;
                                return itemDecisions[key]?.decision;
                              }).filter(Boolean);
                              if (supDecisions.length > 0) {
                                const hasRejected = supDecisions.some(d => d === "REJECTED");
                                const allRecommended = supDecisions.every(d => d === "RECOMMENDED");
                                if (allRecommended) return <span className="tec-badge tec-badge-approved">Recommended</span>;
                                if (hasRejected) return <span className="tec-badge tec-badge-rejected">Rejected</span>;
                                return <span className="tec-badge tec-badge-pending">{supDecisions[0]}</span>;
                              }
                              return isWinner
                                ? <span className="tec-badge tec-badge-approved">Recommended</span>
                                : <span className="tec-badge tec-badge-pending">—</span>;
                            })()}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tecSchedule?.memberDecisions?.length > 0 && (
            <div className="tec-section">
              <div className="tec-section-title">
                👥 TEC Member Decisions ({tecSchedule.memberDecisions.length}/{tecSchedule.activeMemberCount} responded)
              </div>
              <div className="tec-schedule-table-wrap">
                <table className="tec-schedule-table">
                  <thead>
                    <tr>
                      <th>Member</th>
                      <th>Decision</th>
                      <th>Notes</th>
                      <th>Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tecSchedule.memberDecisions.map((d) => (
                      <tr key={d.memberId}>
                        <td>{d.name}</td>
                        <td>
                          <span className={`tec-badge ${getStatusBadge(d.decision).cls}`}>
                            {getStatusBadge(d.decision).label}
                          </span>
                        </td>
                        <td>{d.notes || "—"}</td>
                        <td>{formatDate(d.decidedAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

         {tecSchedule?.status === "PENDING" && !tecSchedule.memberDecisions?.some(d => d.userId === user.id) && (
  <div className="tec-decision-section">
              <div className="tec-section-title">⚖️ TEC Decision Entry — Per Item</div>
              <div className="tec-decision-body">
                {loadingItemDecisions ? (
                  <div className="tec-loading">Loading decisions...</div>
                ) : (
                  <div className="tec-schedule-table-wrap">
                    <table className="tec-schedule-table">
                      <thead>
                        <tr>
                          <th>Item</th>
                          <th>Supplier</th>
                          <th>Unit Price</th>
                          <th>Total</th>
                          <th>Decision</th>
                          <th>Remarks</th>
                        </tr>
                      </thead>
                      <tbody>
                        {items.map((item) =>
                          suppliers.map((sup) => {
                            const ip = (sup.item_prices || []).find(
                              (p) => Number(p.purchase_request_id) === Number(item.purchase_request_id)
                            );
                            const key = `${item.purchase_request_id}_${sup.id}`;
                            const entry = itemDecisions[key] || { decision: "", remarks: "" };
                            const isWinner = winnerIds.includes(Number(sup.id));
                            const unit = parseFloat(ip?.unit_price || 0);
                            const qty = parseFloat(ip?.quantity || item.quantity || 1);
                            return (
                              <tr key={key} className={isWinner ? "tec-row-winner" : ""}>
                                <td>
                                  <div className="tec-sup-name">{item.item_name}</div>
                                  {item.item_description && (
                                    <div className="tec-sup-email">{item.item_description}</div>
                                  )}
                                </td>
                                <td>
                                  <div className="tec-sup-name">{sup.name}</div>
                                  {isWinner && (
                                    <span className="tec-winner-tag">🏆 Selected by Clerk</span>
                                  )}
                                </td>
                                <td className="tec-price-cell">
                                  {unit > 0 ? `Rs. ${unit.toFixed(2)}` : "—"}
                                  {ip?.quantity && <div className="tec-qty-note">×{qty}</div>}
                                </td>
                                <td className="tec-total-cell">
                                  {unit > 0 ? `Rs. ${(unit * qty).toFixed(2)}` : "—"}
                                </td>
                                <td>
                                  <select
                                    className="tec-textarea"
                                    style={{ padding: "0.35rem 0.5rem", resize: "none", height: "auto" }}
                                    value={entry.decision}
                                    onChange={(e) =>
                                      handleItemDecisionChange(item.purchase_request_id, sup.id, "decision", e.target.value)
                                    }
                                  >
                                    {ITEM_DECISION_OPTIONS.map((opt) => (
                                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                                    ))}
                                  </select>
                                </td>
                                <td>
                                  <input
                                    type="text"
                                    className="tec-textarea"
                                    style={{ padding: "0.35rem 0.5rem", resize: "none", height: "auto" }}
                                    placeholder="Remarks..."
                                    value={entry.remarks}
                                    onChange={(e) =>
                                      handleItemDecisionChange(item.purchase_request_id, sup.id, "remarks", e.target.value)
                                    }
                                  />
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                )}

                <button
                  className="tec-submit-btn"
                  onClick={handleSaveItemDecisions}
                  disabled={savingItemDecisions}
                  style={{ marginTop: "0.5rem" }}
                >
                  {savingItemDecisions ? "Saving..." : "💾 Save Item Decisions"}
                </button>

                <div style={{ borderTop: "1px solid #e2e8f0", paddingTop: "1rem", marginTop: "1rem" }}>
                  <div className="tec-section-title" style={{ marginBottom: "0.75rem" }}>
                    ⚖️ Overall Schedule Decision
                  </div>
                  <div className="tec-decision-btns">
                    {DECISION_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        className={`tec-decision-opt ${opt.className} ${decision === opt.value ? "tec-decision-selected" : ""}`}
                        onClick={() => setDecision(opt.value)}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  <div className="tec-notes-field" style={{ marginTop: "0.75rem" }}>
                    <label className="tec-field-label">Decision Notes / Remarks</label>
                    <textarea
                      className="tec-textarea"
                      rows={3}
                      placeholder="Enter your remarks, conditions, or reasons..."
                      value={decisionNotes}
                      onChange={(e) => setDecisionNotes(e.target.value)}
                    />
                  </div>
                  <button
                    className="tec-submit-btn"
                    onClick={handleSubmitDecision}
                    disabled={!decision || submitting}
                    style={{ marginTop: "0.75rem" }}
                  >
                    {submitting ? "Submitting..." : "Submit Overall Decision"}
                  </button>
                </div>
              </div>
            </div>
          )}

          {tecSchedule?.status === "PENDING" && tecSchedule.memberDecisions?.some(d => d.userId === user.id) && (
            <div className="tec-decided-banner">
              <div className="tec-decided-title">
                Your decision has been recorded. Waiting for other TEC members ({tecSchedule.memberDecisions.length}/{tecSchedule.activeMemberCount} responded).
              </div>
            </div>
          )}

          {tecSchedule?.status && tecSchedule.status !== "PENDING" && (
            <div className="tec-decided-banner">
              <div className="tec-decided-title">
                Decision recorded: {getStatusBadge(tecSchedule.status).label}
              </div>
              {tecSchedule.notes && (
                <div className="tec-decided-notes">"{tecSchedule.notes}"</div>
              )}
              {tecSchedule.decidedAt && (
                <div className="tec-decided-meta">on {formatDate(tecSchedule.decidedAt)}</div>
              )}
            </div>
          )}
   {!reportGenerated ? (
  <div style={{ marginTop: "1rem", display: "flex", gap: "0.75rem", flexWrap: "wrap", alignItems: "center" }}>
    <input
      type="text"
      placeholder="TEC Report Page From"
      value={reportPageFrom}
      onChange={(e) => setReportPageFrom(e.target.value)}
      style={{ padding: "0.5rem", border: "1px solid #cbd5e1", borderRadius: 6, width: 140 }}
    />
    <input
      type="text"
      placeholder="TEC Report Page To"
      value={reportPageTo}
      onChange={(e) => setReportPageTo(e.target.value)}
      style={{ padding: "0.5rem", border: "1px solid #cbd5e1", borderRadius: 6, width: 140 }}
    />
    <button
      className="tec-excel-btn"
      onClick={handleGenerateReport}
      disabled={generatingReport}
      style={{ background: "#2563eb" }}
    >
      {generatingReport ? "⏳ Generating..." : "📋 Generate Committee Report"}
    </button>
  </div>
) : (
  <div style={{ marginTop: "1rem", display: "flex", gap: "0.75rem", flexWrap: "wrap", alignItems: "center" }}>
    <span style={{ color: "#166534", fontWeight: 600 }}>
      ✅ Report generated{committeeReport?.committeeType ? ` — sent to ${committeeReport.committeeType} Committee` : ""}
    </span>
    <button
      className="tec-excel-btn"
      onClick={handleDownloadReport}
      disabled={downloadingReport}
    >
      {downloadingReport ? "⏳ Downloading..." : "⬇ Download Report"}
    </button>
  </div>
)}
          {reportGenerated && committeeReport && (
            <div style={{
              background: "#f0fdf4",
              border: "1px solid #86efac",
              borderRadius: "12px",
              padding: "1.25rem 1.5rem",
              marginTop: "1rem",
            }}>
              <div style={{ fontWeight: "700", color: "#15803d", marginBottom: "0.75rem" }}>
                ✅ Committee Report Generated
              </div>
              <div style={{ fontSize: "0.875rem", color: "#166534", lineHeight: "1.6" }}>
                <p><strong>Job:</strong> {committeeReport.jobNumber}</p>
                <p><strong>Total Amount:</strong> Rs. {committeeReport.totalAmountJob.toFixed(2)}</p>
                <p><strong>Recommended Suppliers:</strong> {committeeReport.recommendedSuppliers.length}</p>
                <p><strong>Rejected Suppliers:</strong> {committeeReport.rejectedSuppliers.length}</p>
              </div>
            </div>
          )}

        </div>
      )}
    </div>
  );
}