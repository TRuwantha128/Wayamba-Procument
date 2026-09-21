import { useState, useEffect, useMemo } from "react";
import {
  Users,
  CheckCircle2,
  Clock,
  XCircle,
  AlertTriangle,
  FileText,
  CalendarClock,
  Lock,
} from "lucide-react";
import Alert from "./Alert";
import Modal from "./Modal";
import {
  getQuotationSchedule,
  saveSupplierQuotation,
  getQuotationDocumentUrl,
} from "../api/quotationEndpoints";
import { getTecSchedule } from "../api/tecBoardEndpoints";
import { formatDisplayDate, toISODate, dayValue, todayISO as todayLocalISO } from "../utils/clerkJobs";
import "./QuotationRegister.css";

const todayISO = todayLocalISO;

const startOfDay = (value) => dayValue(value);

const getResponse = (s) => {
  const deadline = s.submission_deadline ? startOfDay(s.submission_deadline) : null;
  if (s.quotation_received) {
    if (deadline && s.submission_date && startOfDay(s.submission_date) > deadline) {
      return { key: "late", label: "Received (Late)", tone: "warning", Icon: AlertTriangle };
    }
    return { key: "received", label: "Received", tone: "success", Icon: CheckCircle2 };
  }
  if (deadline && startOfDay(new Date()) > deadline) {
    return { key: "no-response", label: "Not Received", tone: "danger", Icon: XCircle };
  }
  return { key: "awaiting", label: "Awaiting", tone: "info", Icon: Clock };
};

const FILTERS = [
  { key: "all", label: "All Invited", match: () => true },
  { key: "received", label: "Received", match: (r) => r.key === "received" || r.key === "late" },
  { key: "pending", label: "Not Received", match: (r) => r.key === "awaiting" || r.key === "no-response" },
];

export default function QuotationRegister({ jobId, onOpenSchedule, onChanged }) {
  const [schedule, setSchedule] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [locked, setLocked] = useState(false);
  const [filter, setFilter] = useState("all");
  const [marking, setMarking] = useState(null);
  const [markDate, setMarkDate] = useState(todayISO());
  const [markNote, setMarkNote] = useState("");
  const [savingId, setSavingId] = useState(null);

  useEffect(() => {
    if (jobId) load();
  }, [jobId]);

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await getQuotationSchedule(jobId);
      setSchedule(res.data);
      try {
        const tecRes = await getTecSchedule(jobId);
        const tecData = tecRes.data.data || tecRes.data;
        setLocked(!!(tecData && tecData.id && ["PENDING", "APPROVED"].includes(tecData.status)));
      } catch {
        setLocked(false);
      }
    } catch (err) {
      setError(err.response?.data?.message || "Failed to load quotation register");
    } finally {
      setLoading(false);
    }
  };

  const suppliers = useMemo(() => {
    const list = [...(schedule?.suppliers || [])];
    list.sort((a, b) => String(a.name).localeCompare(String(b.name)));
    return list.map((s) => ({ ...s, response: getResponse(s) }));
  }, [schedule]);

  const winnerIds = (schedule?.winner_supplier_ids || []).map(Number);

  const stats = useMemo(() => {
    const received = suppliers.filter((s) => s.response.key === "received" || s.response.key === "late").length;
    const late = suppliers.filter((s) => s.response.key === "late").length;
    const noResponse = suppliers.filter((s) => s.response.key === "no-response").length;
    const awaiting = suppliers.filter((s) => s.response.key === "awaiting").length;
    return { invited: suppliers.length, received, late, noResponse, awaiting };
  }, [suppliers]);

  const deadlines = [...new Set(suppliers.map((s) => s.submission_deadline).filter(Boolean).map((d) => formatDisplayDate(d)))];
  const sentDates = suppliers.map((s) => s.request_sent_at).filter(Boolean).sort();

  const visible = suppliers.filter((s) => (FILTERS.find((f) => f.key === filter) || FILTERS[0]).match(s.response));

  const buildPayload = (supplier, received, submissionDate, note) => {
    const formData = new FormData();
    formData.append("quotationReceived", received);
    if (submissionDate) formData.append("submissionDate", submissionDate);
    if (note) formData.append("evaluationResult", note);
    if (supplier.quoted_price) formData.append("quotedPrice", supplier.quoted_price);
    const ipPayload = (supplier.item_prices || []).map((p) => ({
      purchaseRequestId: p.purchase_request_id,
      requestItemId: p.request_item_id,
      unitPrice: p.unit_price,
      quantity: p.quantity,
      vatPercentage: p.vat_percentage,
      vatReceived: p.vat_received,
      brand: p.brand || "",
      model: p.model || "",
      countryOfOrigin: p.country_of_origin || "",
    }));
    formData.append("itemPrices", JSON.stringify(ipPayload));
    return formData;
  };

  const openMarkReceived = (supplier) => {
    setMarking(supplier);
    const sent = supplier.request_sent_at ? toISODate(supplier.request_sent_at) : "";
    const today = todayISO();
    setMarkDate(supplier.submission_date ? toISODate(supplier.submission_date) : sent && sent > today ? sent : today);
    setMarkNote(supplier.evaluation_result || "");
  };

  const confirmMarkReceived = async () => {
    if (!marking) return;
    if (!markDate) {
      setError("Please enter the date the quotation was received");
      return;
    }
    const sentISO = marking.request_sent_at ? toISODate(marking.request_sent_at) : "";
    if (sentISO && markDate < sentISO) {
      setError(`The received date cannot be before the request was sent (${formatDisplayDate(marking.request_sent_at)})`);
      return;
    }
    if (markDate > todayISO()) {
      setError("The received date cannot be a future date");
      return;
    }
    setSavingId(marking.id);
    setError("");
    try {
      await saveSupplierQuotation(jobId, marking.id, buildPayload(marking, true, markDate, markNote));
      setSuccess(`${marking.name} marked as received`);
      setMarking(null);
      await load();
      if (onChanged) onChanged();
    } catch (err) {
      setError(err.response?.data?.message || "Failed to update supplier");
    } finally {
      setSavingId(null);
    }
  };

  const markNotReceived = async (supplier) => {
    setSavingId(supplier.id);
    setError("");
    try {
      await saveSupplierQuotation(jobId, supplier.id, buildPayload(supplier, false, "", supplier.evaluation_result));
      setSuccess(`${supplier.name} marked as not received`);
      await load();
      if (onChanged) onChanged();
    } catch (err) {
      setError(err.response?.data?.message || "Failed to update supplier");
    } finally {
      setSavingId(null);
    }
  };

  if (loading) {
    return <div className="qr-loading">Loading quotation register...</div>;
  }

  return (
    <div className="qr">
      {error && <Alert type="error">{error}</Alert>}
      {success && <Alert type="success">{success}</Alert>}

      <div className="qr-stats">
        <div className="qr-stat">
          <span className="qr-stat-icon qr-tone-neutral"><Users size={18} /></span>
          <div>
            <div className="qr-stat-value">{stats.invited}</div>
            <div className="qr-stat-label">Suppliers Invited</div>
          </div>
        </div>
        <div className="qr-stat">
          <span className="qr-stat-icon qr-tone-success"><CheckCircle2 size={18} /></span>
          <div>
            <div className="qr-stat-value">{stats.received}</div>
            <div className="qr-stat-label">Quotations Received{stats.late > 0 ? ` (${stats.late} late)` : ""}</div>
          </div>
        </div>
        <div className="qr-stat">
          <span className="qr-stat-icon qr-tone-info"><Clock size={18} /></span>
          <div>
            <div className="qr-stat-value">{stats.awaiting}</div>
            <div className="qr-stat-label">Awaiting (before deadline)</div>
          </div>
        </div>
        <div className="qr-stat">
          <span className="qr-stat-icon qr-tone-danger"><XCircle size={18} /></span>
          <div>
            <div className="qr-stat-value">{stats.noResponse}</div>
            <div className="qr-stat-label">Not Received (deadline passed)</div>
          </div>
        </div>
      </div>

      <div className="qr-meta">
        <span><CalendarClock size={15} /> Requests sent: <strong>{sentDates.length ? formatDisplayDate(sentDates[0]) : "—"}</strong></span>
        <span><CalendarClock size={15} /> Submission deadline: <strong>{deadlines.length ? deadlines.join(", ") : "—"}</strong></span>
        {locked && (
          <span className="qr-locked"><Lock size={14} /> Sent to TEC Board — register is read-only</span>
        )}
      </div>

      <div className="qr-card">
        <div className="qr-card-head">
          <div className="qr-filters">
            {FILTERS.map((f) => (
              <button
                key={f.key}
                type="button"
                className={`qr-filter ${filter === f.key ? "active" : ""}`}
                onClick={() => setFilter(f.key)}
              >
                {f.label}
                <span className="qr-filter-count">{suppliers.filter((s) => f.match(s.response)).length}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="qr-table-scroll">
          <table className="qr-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Supplier</th>
                <th>Request Sent</th>
                <th>Deadline</th>
                <th>Response</th>
                <th>Received On</th>
                <th className="qr-right">Quoted Total (Rs.)</th>
                <th>Documents</th>
                <th className="qr-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {visible.length === 0 ? (
                <tr>
                  <td colSpan={9} className="qr-empty">
                    {suppliers.length === 0 ? "No quotation requests have been sent for this job." : "No suppliers in this list."}
                  </td>
                </tr>
              ) : (
                visible.map((s, idx) => {
                  const { Icon } = s.response;
                  const isWinner = winnerIds.includes(Number(s.id));
                  const received = s.response.key === "received" || s.response.key === "late";
                  const hasPrices = parseFloat(s.quoted_price || 0) > 0;
                  return (
                    <tr key={s.id} className={received ? "" : "qr-row-muted"}>
                      <td className="qr-index">{idx + 1}</td>
                      <td>
                        <div className="qr-supplier">
                          <span className="qr-avatar">{String(s.name || "?").charAt(0).toUpperCase()}</span>
                          <div>
                            <div className="qr-supplier-name">
                              {s.name}
                              {isWinner && <span className="qr-winner">Selected</span>}
                            </div>
                            <div className="qr-supplier-email">{s.email}</div>
                          </div>
                        </div>
                      </td>
                      <td>{formatDisplayDate(s.request_sent_at)}</td>
                      <td>{formatDisplayDate(s.submission_deadline)}</td>
                      <td>
                        <span className={`qr-pill qr-tone-${s.response.tone}`}>
                          <Icon size={13} /> {s.response.label}
                        </span>
                        {received && !hasPrices && <div className="qr-missing">Prices not entered</div>}
                      </td>
                      <td>{received ? formatDisplayDate(s.submission_date) : "—"}</td>
                      <td className="qr-right qr-amount">
                        {received && parseFloat(s.quoted_price || 0) > 0
                          ? parseFloat(s.quoted_price).toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                          : "—"}
                      </td>
                      <td>
                        {s.documents?.length > 0 ? (
                          <div className="qr-docs">
                            {s.documents.map((doc) => (
                              <a
                                key={doc.id}
                                href={getQuotationDocumentUrl(doc.id)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="qr-doc"
                                title={doc.original_name}
                              >
                                <FileText size={13} />
                                {(doc.original_name || "doc").slice(0, 12)}
                              </a>
                            ))}
                          </div>
                        ) : (
                          <span className="qr-muted">None</span>
                        )}
                      </td>
                      <td className="qr-right">
                        <div className="qr-actions">
                          {!locked && !received && (
                            <button
                              type="button"
                              className="qr-btn qr-btn-primary"
                              onClick={() => openMarkReceived(s)}
                              disabled={savingId === s.id}
                            >
                              Mark Received
                            </button>
                          )}
                          {!locked && received && (
                            <>
                              <button
                                type="button"
                                className={`qr-btn ${hasPrices ? "qr-btn-ghost" : "qr-btn-primary"}`}
                                onClick={() => onOpenSchedule && onOpenSchedule(s.id)}
                              >
                                {hasPrices ? "Edit Quotation" : "Enter Prices"}
                              </button>
                              <button
                                type="button"
                                className="qr-btn qr-btn-ghost"
                                onClick={() => markNotReceived(s)}
                                disabled={savingId === s.id}
                              >
                                {savingId === s.id ? "Saving..." : "Undo"}
                              </button>
                            </>
                          )}
                          {locked && (
                            <button
                              type="button"
                              className="qr-btn qr-btn-ghost"
                              onClick={() => onOpenSchedule && onOpenSchedule(s.id)}
                            >
                              View
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <p className="qr-footnote">
        Every supplier a quotation request was sent to stays on this register, including suppliers who did not respond.
        Their status is shown as Not Received and they appear under Not Quoted in the Excel schedule.
      </p>

      <Modal isOpen={!!marking} onClose={() => setMarking(null)} title="Mark Quotation Received">
        {marking && (
          <div className="qr-modal">
            <div className="qr-modal-supplier">
              <strong>{marking.name}</strong>
              <span>{marking.email}</span>
            </div>
            <label className="qr-modal-label" htmlFor="qr-mark-date">Date Received *</label>
            <input
              id="qr-mark-date"
              type="date"
              className="qr-modal-input"
              value={markDate}
              min={marking.request_sent_at ? toISODate(marking.request_sent_at) : undefined}
              max={todayISO()}
              onChange={(e) => setMarkDate(e.target.value)}
            />
            {marking.submission_deadline && markDate && startOfDay(markDate) > startOfDay(marking.submission_deadline) && (
              <div className="qr-modal-warn">
                <AlertTriangle size={14} /> This date is after the deadline ({formatDisplayDate(marking.submission_deadline)}). It will be recorded as late.
              </div>
            )}
            <label className="qr-modal-label" htmlFor="qr-mark-note">Notes</label>
            <textarea
              id="qr-mark-note"
              className="qr-modal-input"
              rows={3}
              placeholder="Optional"
              value={markNote}
              onChange={(e) => setMarkNote(e.target.value)}
            />
            <div className="qr-modal-actions">
              <button type="button" className="qr-btn qr-btn-ghost" onClick={() => setMarking(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="qr-btn qr-btn-primary"
                onClick={confirmMarkReceived}
                disabled={savingId === marking.id}
              >
                {savingId === marking.id ? "Saving..." : "Confirm Received"}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
