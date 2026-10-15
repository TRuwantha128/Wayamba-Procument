import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import {
  Download,
  CheckCircle2,
  Circle,
  AlertTriangle,
  Loader2,
  CloudOff,
  Check,
  Upload,
  FileText,
  FileImage,
  FileSpreadsheet,
  File,
  X,
  ShieldCheck,
  Trophy,
  Lock,
  CalendarClock,
  Globe,
} from "lucide-react";
import Alert from "../components/Alert";
import {
  getQuotationSchedule,
  saveSupplierQuotation,
  downloadQuotationExcel,
  openQuotationDocument,
  deleteQuotationDocument,
} from "../api/quotationEndpoints";
import { sendScheduleToTecBoard, getTecSchedule } from "../api/tecBoardEndpoints";
import {
  formatDisplayDate,
  toISODate,
  todayISO,
  dayValue,
  getQuotationResponse,
} from "../utils/clerkJobs";
import { dialog } from "../utils/dialog";
import "./Procurementschedule.css";

const AUTOSAVE_DELAY = 1000;
const MAX_FILE_SIZE = 20 * 1024 * 1024;
const BLOCKED_EXTENSIONS = [
  "exe", "bat", "cmd", "com", "msi", "scr", "dll", "sh", "ps1",
  "vbs", "js", "mjs", "jar", "html", "htm", "php", "app", "apk",
];

const SUPPLIER_ACCENTS = [
  { accent: "#2563eb", soft: "#eff6ff" },
  { accent: "#7c3aed", soft: "#f5f3ff" },
  { accent: "#0d9488", soft: "#f0fdfa" },
  { accent: "#e11d48", soft: "#fff1f2" },
  { accent: "#ea580c", soft: "#fff7ed" },
  { accent: "#4f46e5", soft: "#eef2ff" },
  { accent: "#0891b2", soft: "#ecfeff" },
  { accent: "#c026d3", soft: "#fdf4ff" },
];

function OnlineSubmission({ info }) {
  if (!info) return null;
  const when = new Date(info.last_submitted_at).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const facts = [
    ["VAT No.", info.vat_number],
    ["Valid for", info.validity],
    ["Warranty", info.warranty],
    ["Delivery", info.delivery_period],
  ].filter(([, v]) => v);
  return (
    <div className="ps-online">
      <div className="ps-online-head">
        <Globe size={14} /> Sent by the supplier on the portal, {when}
        {info.submit_count > 1 && <span> (updated {info.submit_count - 1} time{info.submit_count > 2 ? "s" : ""})</span>}
      </div>
      {facts.length > 0 && (
        <dl className="ps-online-facts">
          {facts.map(([k, v]) => (<div key={k}><dt>{k}</dt><dd>{v}</dd></div>))}
        </dl>
      )}
      {info.supplier_notes && <p className="ps-online-notes">“{info.supplier_notes}”</p>}
    </div>
  );
}

const money = (n) =>
  Number(n || 0).toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const fileIcon = (name = "", type = "") => {
  const ext = name.split(".").pop().toLowerCase();
  if (type.startsWith("image/") || ["jpg", "jpeg", "png", "gif", "webp", "bmp", "tif", "tiff"].includes(ext)) return FileImage;
  if (["xls", "xlsx", "csv", "ods"].includes(ext)) return FileSpreadsheet;
  if (["pdf", "doc", "docx", "odt", "rtf", "txt"].includes(ext)) return FileText;
  return File;
};

const buildEntry = (s) => ({
  quotationReceived: !!s.quotation_received,
  submissionDate: toISODate(s.submission_date),
  evaluationResult: s.evaluation_result || "",
});

const buildItemPrice = (existing, item) => ({
  unitPrice: existing?.unit_price ?? "",
  quantity: existing?.quantity ?? item.quantity ?? 1,
  vatPercentage: existing?.vat_percentage ?? 0,
  vatReceived: !!existing?.vat_received,
  brand: existing?.brand ?? "",
  model: existing?.model ?? "",
  countryOfOrigin: existing?.country_of_origin ?? "",
});

export default function ProcurementSchedule({ jobId, jobNumber, jobTitle, focusSupplierId, onWinnerSelected }) {
  const [schedule, setSchedule] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [entries, setEntries] = useState({});
  const [itemPrices, setItemPrices] = useState({});
  const [saveState, setSaveState] = useState({});
  const [uploading, setUploading] = useState({});
  const [dragOver, setDragOver] = useState(null);
  const [downloadingExcel, setDownloadingExcel] = useState(false);
  const [highlightId, setHighlightId] = useState(null);

  const [tecSchedule, setTecSchedule] = useState(null);
  const [sendingToTec, setSendingToTec] = useState(false);
  const [sentToTec, setSentToTec] = useState(false);

  const latest = useRef({ entries: {}, itemPrices: {}, schedule: null });
  const timers = useRef({});
  const versions = useRef({});
  const inflight = useRef({});
  const fileRefs = useRef({});

  latest.current = { entries, itemPrices, schedule };

  useEffect(() => {
    if (jobId) loadSchedule();
  }, [jobId]);

  useEffect(() => {
    const onBeforeUnload = (e) => {
      const busy = Object.values(saveState).some((s) => s.status === "pending" || s.status === "saving");
      if (busy) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [saveState]);

  useEffect(() => {
    return () => {
      Object.keys(timers.current).forEach((sid) => {
        if (timers.current[sid]) {
          clearTimeout(timers.current[sid]);
          timers.current[sid] = null;
          persist(sid, [], true);
        }
      });
    };
  }, []);

  useEffect(() => {
    if (!focusSupplierId || loading) return;
    const el = document.getElementById(`ps-card-${focusSupplierId}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
      setHighlightId(Number(focusSupplierId));
      const t = setTimeout(() => setHighlightId(null), 2200);
      return () => clearTimeout(t);
    }
  }, [focusSupplierId, loading]);

  const loadSchedule = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await getQuotationSchedule(jobId);
      const data = res.data;
      const ent = {};
      const ip = {};
      (data.suppliers || []).forEach((s) => {
        ent[s.id] = buildEntry(s);
        ip[s.id] = {};
        (data.items || []).forEach((item) => {
          const existing = (s.item_prices || []).find((p) => Number(p.request_item_id) === Number(item.id));
          ip[s.id][item.id] = buildItemPrice(existing, item);
        });
      });
      setSchedule(data);
      setEntries(ent);
      setItemPrices(ip);

      try {
        const tecRes = await getTecSchedule(jobId);
        const tecData = tecRes.data.data || tecRes.data;
        if (tecData && tecData.id && tecData.status) {
          setTecSchedule(tecData);
          setSentToTec(["PENDING", "APPROVED"].includes(tecData.status));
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

  const supplierById = (sid) =>
    (latest.current.schedule?.suppliers || []).find((s) => Number(s.id) === Number(sid));

  const dateError = (sid, value) => {
    if (!value) return "";
    const s = supplierById(sid);
    const sent = s?.request_sent_at ? dayValue(s.request_sent_at) : null;
    const v = dayValue(value);
    if (sent && v < sent) return `Cannot be before the request was sent (${formatDisplayDate(s.request_sent_at)})`;
    if (v > dayValue(new Date())) return "Cannot be a future date";
    return "";
  };

  const setStatus = (sid, status, extra = {}) =>
    setSaveState((prev) => ({ ...prev, [sid]: { ...prev[sid], status, ...extra } }));

  const buildFormData = (sid, files) => {
    const { entries: ent, itemPrices: ip, schedule: sch } = latest.current;
    const entry = ent[sid] || {};
    const prices = ip[sid] || {};
    const items = sch?.items || [];
    const supplier = supplierById(sid);
    const saved = supplier?.item_prices || [];

    const payload = items
      .filter((item) => {
        const p = prices[item.id] || {};
        const hasValue = p.unitPrice !== "" && p.unitPrice !== null && p.unitPrice !== undefined;
        const hasDetails = !!(p.brand || p.model || p.countryOfOrigin);
        const hasRow = saved.some((row) => Number(row.request_item_id) === Number(item.id));
        return hasValue || hasDetails || hasRow;
      })
      .map((item) => {
        const p = prices[item.id] || {};
        return {
          purchaseRequestId: item.purchase_request_id,
          requestItemId: item.id,
          unitPrice: p.unitPrice === "" ? null : p.unitPrice,
          quantity: p.quantity || item.quantity || 1,
          vatPercentage: p.vatReceived ? p.vatPercentage || 0 : 0,
          vatReceived: !!p.vatReceived,
          brand: p.brand || "",
          model: p.model || "",
          countryOfOrigin: p.countryOfOrigin || "",
        };
      });

    const formData = new FormData();
    formData.append("quotationReceived", !!entry.quotationReceived);
    if (entry.quotationReceived && entry.submissionDate) formData.append("submissionDate", entry.submissionDate);
    if (entry.evaluationResult) formData.append("evaluationResult", entry.evaluationResult);
    formData.append("itemPrices", JSON.stringify(payload));
    (files || []).forEach((f) => formData.append("documents", f));
    return formData;
  };

  const persist = useCallback(async (sid, files = [], silent = false) => {
    while (inflight.current[sid]) {
      try {
        await inflight.current[sid];
      } catch {
        break;
      }
    }
    const entry = latest.current.entries[sid] || {};
    if (dateError(sid, entry.submissionDate)) {
      if (!silent) setStatus(sid, "invalid");
      return;
    }
    const version = versions.current[sid] || 0;
    if (!silent) setStatus(sid, "saving");

    const run = (async () => {
      const res = await saveSupplierQuotation(jobId, sid, buildFormData(sid, files));
      return res.data;
    })();
    inflight.current[sid] = run;

    try {
      const saved = await run;
      setSchedule((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          suppliers: prev.suppliers.map((s) =>
            Number(s.id) === Number(sid)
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
          ),
        };
      });
      if (!silent) {
        if ((versions.current[sid] || 0) === version) {
          setStatus(sid, "saved", { at: new Date(), message: "" });
        }
      }
    } catch (err) {
      if (!silent) {
        setStatus(sid, "error", { message: err.response?.data?.message || "Could not save" });
      }
      throw err;
    } finally {
      if (inflight.current[sid] === run) inflight.current[sid] = null;
    }
  }, [jobId]);

  const queueSave = (sid, delay = AUTOSAVE_DELAY) => {
    versions.current[sid] = (versions.current[sid] || 0) + 1;
    if (timers.current[sid]) clearTimeout(timers.current[sid]);
    setStatus(sid, "pending");
    timers.current[sid] = setTimeout(() => {
      timers.current[sid] = null;
      persist(sid).catch(() => {});
    }, delay);
  };

  const updateEntry = (sid, patch, delay) => {
    const next = { ...latest.current.entries, [sid]: { ...latest.current.entries[sid], ...patch } };
    latest.current.entries = next;
    setEntries(next);
    queueSave(sid, delay);
  };

  const updateItem = (sid, itemId, patch) => {
    const cur = latest.current.itemPrices;
    const next = {
      ...cur,
      [sid]: { ...cur[sid], [itemId]: { ...cur[sid]?.[itemId], ...patch } },
    };
    latest.current.itemPrices = next;
    setItemPrices(next);
    queueSave(sid);
  };

  const toggleReceived = (sid, checked) => {
    const s = supplierById(sid);
    const entry = latest.current.entries[sid] || {};
    const patch = { quotationReceived: checked };
    if (checked && !entry.submissionDate) {
      const today = todayISO();
      const sent = s?.request_sent_at ? toISODate(s.request_sent_at) : "";
      patch.submissionDate = sent && sent > today ? sent : today;
    }
    updateEntry(sid, patch, 0);
  };

  const handleFiles = async (sid, fileList) => {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    const rejected = files.filter((f) => BLOCKED_EXTENSIONS.includes(f.name.split(".").pop().toLowerCase()));
    const tooBig = files.filter((f) => f.size > MAX_FILE_SIZE);
    const ok = files.filter((f) => !rejected.includes(f) && !tooBig.includes(f));
    if (rejected.length) setError(`Not allowed: ${rejected.map((f) => f.name).join(", ")} (program or script files)`);
    else if (tooBig.length) setError(`Too large (max 20 MB): ${tooBig.map((f) => f.name).join(", ")}`);
    if (!ok.length) return;

    if (timers.current[sid]) {
      clearTimeout(timers.current[sid]);
      timers.current[sid] = null;
    }
    setUploading((prev) => ({ ...prev, [sid]: true }));
    try {
      await persist(sid, ok);
      showSuccess(`${ok.length} document${ok.length > 1 ? "s" : ""} attached`);
    } catch (err) {
      setError(err.response?.data?.message || "Failed to upload document");
    } finally {
      setUploading((prev) => ({ ...prev, [sid]: false }));
      if (fileRefs.current[sid]) fileRefs.current[sid].value = "";
    }
  };

  const removeDocument = async (sid, doc) => {
    const ok = await dialog.confirm(`Remove "${doc.original_name}" from this quotation?`, {
      title: "Remove document?",
      confirmText: "Remove",
    });
    if (!ok) return;
    try {
      await deleteQuotationDocument(jobId, doc.id);
      setSchedule((prev) => ({
        ...prev,
        suppliers: prev.suppliers.map((s) =>
          Number(s.id) === Number(sid)
            ? { ...s, documents: (s.documents || []).filter((d) => d.id !== doc.id) }
            : s
        ),
      }));
    } catch (err) {
      setError(err.response?.data?.message || "Failed to remove document");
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
      a.download = `Price_Schedule_${(schedule?.job_number || String(jobId)).replace(/\//g, "-")}.xlsx`;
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

  const suppliers = schedule?.suppliers || [];
  const items = schedule?.items || [];
  const winnerIds = (schedule?.winner_supplier_ids || []).map(Number);

  const totals = useMemo(() => {
    const t = {};
    suppliers.forEach((s) => {
      let sum = 0;
      items.forEach((item) => {
        const p = itemPrices[s.id]?.[item.id] || {};
        sum += (parseFloat(p.unitPrice) || 0) * (parseFloat(p.quantity) || parseFloat(item.quantity) || 1);
      });
      t[s.id] = sum;
    });
    return t;
  }, [suppliers, items, itemPrices]);

  const ranked = suppliers
    .filter((s) => entries[s.id]?.quotationReceived && totals[s.id] > 0)
    .sort((a, b) => totals[a.id] - totals[b.id]);
  const lowestTotal = ranked[0] ? totals[ranked[0].id] : 0;
  const cents = (v) => Math.round((Number(v) || 0) * 100);
  const sameAsLowest = (sid) => ranked.length > 0 && cents(totals[sid]) === cents(lowestTotal);
  const tiedCount = ranked.filter((s) => sameAsLowest(s.id)).length;
  const lowestId = ranked[0] && tiedCount === 1 ? ranked[0].id : null;

  const accentStyle = (sid) => {
    if (suppliers.length < 2) return undefined;
    const idx = suppliers.findIndex((s) => Number(s.id) === Number(sid));
    const c = SUPPLIER_ACCENTS[(idx < 0 ? 0 : idx) % SUPPLIER_ACCENTS.length];
    return { "--ps-accent": c.accent, "--ps-soft": c.soft };
  };
  const accentClass = suppliers.length >= 2 ? "ps-card-accent" : "";

  const responses = {};
  suppliers.forEach((s) => {
    responses[s.id] = getQuotationResponse(
      entries[s.id]?.quotationReceived,
      entries[s.id]?.submissionDate,
      s.submission_deadline
    );
  });

  const receivedList = suppliers.filter((s) => entries[s.id]?.quotationReceived);
  const awaitingList = suppliers.filter((s) => responses[s.id].key === "awaiting");
  const missingPrices = receivedList.filter((s) =>
    items.some((item) => !(parseFloat(itemPrices[s.id]?.[item.id]?.unitPrice) > 0))
  );
  const missingDates = receivedList.filter((s) => !entries[s.id]?.submissionDate);
  const unsaved = suppliers.filter((s) =>
    ["pending", "saving", "error", "invalid"].includes(saveState[s.id]?.status)
  );

  const checklist = [
    {
      ok: awaitingList.length === 0,
      label: "Every invited supplier has responded, or the deadline has passed",
      hint: awaitingList.length
        ? `Still before deadline: ${awaitingList.map((s) => s.name).join(", ")}`
        : "",
    },
    {
      ok: receivedList.length > 0,
      label: "At least one quotation received",
      hint: "",
    },
    {
      ok: missingPrices.length === 0,
      label: "Unit prices entered for every item of each received quotation",
      hint: missingPrices.length ? `Missing prices: ${missingPrices.map((s) => s.name).join(", ")}` : "",
    },
    {
      ok: missingDates.length === 0,
      label: "Received date recorded for each received quotation",
      hint: missingDates.length ? `Missing date: ${missingDates.map((s) => s.name).join(", ")}` : "",
    },
    {
      ok: unsaved.length === 0,
      label: "All changes saved",
      hint: unsaved.length ? `Waiting to save: ${unsaved.map((s) => s.name).join(", ")}` : "",
    },
  ];
  const readyForTec = checklist.every((c) => c.ok);

  const handleSendToTecBoard = async () => {
    if (!readyForTec) return;
    const notReceived = suppliers.length - receivedList.length;
    const resubmitting = !!tecSchedule && !sentToTec;
    const ok = await dialog.confirm(
      `${receivedList.length} quotation${receivedList.length !== 1 ? "s" : ""} received, ${notReceived} not received. ` +
        (resubmitting
          ? "The updated schedule will be locked again and every TEC member will be asked to evaluate it in a new round."
          : "The schedule will be locked and the TEC Board will be asked to carry out the technical evaluation."),
      { title: resubmitting ? "Resubmit to TEC Board?" : "Send to TEC Board?", confirmText: resubmitting ? "Resubmit" : "Send" }
    );
    if (!ok) return;
    setSendingToTec(true);
    setError("");
    try {
      const res = await sendScheduleToTecBoard(jobId);
      const data = res.data.data || res.data;
      setTecSchedule({ id: data.id, status: "PENDING", sentAt: data.sentAt, round: data.round });
      setSentToTec(true);
      showSuccess(resubmitting ? "Schedule resubmitted to TEC Board." : "Schedule sent to TEC Board successfully.");
      if (onWinnerSelected) onWinnerSelected();
    } catch (err) {
      setError(err.response?.data?.message || "Failed to send to TEC Board");
    } finally {
      setSendingToTec(false);
    }
  };

  const getTecStatusConfig = (status) => {
    const map = {
      PENDING: { label: "Pending Decision", cls: "ps-pill-warning" },
      APPROVED: { label: "Approved", cls: "ps-pill-success" },
      REJECTED: { label: "Rejected", cls: "ps-pill-danger" },
      CLARIFICATION_REQUESTED: { label: "Clarification Requested", cls: "ps-pill-attention" },
      RETURNED: { label: "Returned for Recall / Sample", cls: "ps-pill-attention" },
    };
    return map[status] || { label: status, cls: "" };
  };

  const renderReadOnlyCard = (supplier) => {
    const sid = supplier.id;
    const entry = entries[sid] || buildEntry(supplier);
    const received = !!entry.quotationReceived;
    const response = responses[sid];
    const isWinner = winnerIds.includes(Number(sid));
    const isLowest = Number(sid) === Number(lowestId);
    const total = totals[sid] || 0;
    const docs = supplier.documents || [];

    return (
      <section
        key={sid}
        id={`ps-card-${sid}`}
        className={`ps-card ps-ro ${accentClass} ${received ? "" : "ps-card-muted"} ${isWinner ? "ps-card-winner" : isLowest ? "ps-card-lowest" : ""} ${highlightId === Number(sid) ? "ps-card-focus" : ""}`}
        style={accentStyle(sid)}
      >
        <header className="ps-card-head">
          <div className="ps-card-id">
            <span className="ps-avatar">{String(supplier.name || "?").charAt(0).toUpperCase()}</span>
            <div className="ps-card-name">
              <div className="ps-card-name-row">
                <strong>{supplier.name}</strong>
                <span className={`ps-pill ps-pill-${response.tone}`}>{response.label}</span>
                {supplier.online_submission && received && <span className="ps-pill ps-pill-online"><Globe size={12} /> Online</span>}
                {isWinner && <span className="ps-pill ps-pill-success"><Trophy size={12} /> Selected</span>}
                {isLowest && !isWinner && <span className="ps-pill ps-pill-lowest">Lowest Price</span>}
              </div>
              <span className="ps-card-email">{supplier.email}</span>
            </div>
          </div>
          <div className="ps-card-total">
            <span className="ps-card-total-label">Total Quoted</span>
            <span className="ps-card-total-value">{received && total > 0 ? `Rs. ${money(total)}` : "—"}</span>
          </div>
        </header>

        {received && <OnlineSubmission info={supplier.online_submission} />}

        <div className="ps-ro-meta">
          <div className="ps-ro-meta-item">
            <span>Received on</span>
            <strong>{received ? formatDisplayDate(entry.submissionDate) : "Not received"}</strong>
          </div>
          <div className="ps-ro-meta-item">
            <span>Request sent</span>
            <strong>{formatDisplayDate(supplier.request_sent_at)}</strong>
          </div>
          <div className="ps-ro-meta-item">
            <span>Deadline</span>
            <strong>{formatDisplayDate(supplier.submission_deadline)}</strong>
          </div>
          <div className="ps-ro-meta-item">
            <span>Documents</span>
            <strong>{docs.length}</strong>
          </div>
        </div>

        {!received ? (
          <div className="ps-empty-note">No quotation was received from this supplier. Listed under “Not Quoted” in the price schedule.</div>
        ) : (
          <div className="ps-ro-body">
            <div className="ps-ro-items">
              {items.map((item) => {
                const p = itemPrices[sid]?.[item.id] || buildItemPrice(null, item);
                const qty = parseFloat(p.quantity) || parseFloat(item.quantity) || 1;
                const unit = parseFloat(p.unitPrice) || 0;
                const details = [p.brand, p.model, p.countryOfOrigin].filter((v) => v && String(v).trim());
                return (
                  <div key={item.id} className="ps-ro-item">
                    <div className="ps-ro-item-main">
                      <div className="ps-ro-item-name">{item.item_name}</div>
                      <div className={`ps-ro-item-sub ${details.length ? "" : "ps-ro-missing"}`}>
                        {details.length ? details.join(" · ") : "Brand, model and origin not recorded"}
                      </div>
                    </div>
                    <div className="ps-ro-cell">
                      <span>Qty</span>
                      <strong>{qty}</strong>
                    </div>
                    <div className="ps-ro-cell">
                      <span>Unit price</span>
                      <strong>{unit > 0 ? money(unit) : "—"}</strong>
                    </div>
                    <div className="ps-ro-cell">
                      <span>VAT</span>
                      <strong>{p.vatReceived ? `${parseFloat(p.vatPercentage) || 0}%` : "Not registered"}</strong>
                    </div>
                    <div className="ps-ro-cell ps-ro-cell-total">
                      <span>Line total</span>
                      <strong>{unit > 0 ? `Rs. ${money(unit * qty)}` : "—"}</strong>
                    </div>
                  </div>
                );
              })}
            </div>

            {(entry.evaluationResult || docs.length > 0) && (
              <div className="ps-ro-lower">
                {entry.evaluationResult && (
                  <div className="ps-ro-block">
                    <span className="ps-ro-label">Evaluation Notes</span>
                    <p className="ps-ro-notes">{entry.evaluationResult}</p>
                  </div>
                )}
                {docs.length > 0 && (
                  <div className="ps-ro-block">
                    <span className="ps-ro-label">Quotation Documents</span>
                    <ul className="ps-doc-list">
                      {docs.map((doc) => {
                        const Icon = fileIcon(doc.original_name, doc.file_type);
                        return (
                          <li key={doc.id} className="ps-doc">
                            <Icon size={16} />
                            <a href="#" onClick={(e) => { e.preventDefault(); openQuotationDocument(doc); }} title={doc.original_name}>
                              {doc.original_name || "Document"}
                            </a>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </section>
    );
  };

  const renderSaveStatus = (sid) => {
    const st = saveState[sid] || {};
    if (st.status === "pending" || st.status === "saving")
      return <span className="ps-save ps-save-busy"><Loader2 size={13} className="ps-spin" /> Saving…</span>;
    if (st.status === "error")
      return (
        <span className="ps-save ps-save-error">
          <CloudOff size={13} /> {st.message || "Not saved"}
          <button type="button" onClick={() => persist(sid).catch(() => {})}>Retry</button>
        </span>
      );
    if (st.status === "invalid")
      return <span className="ps-save ps-save-error"><AlertTriangle size={13} /> Fix the date to save</span>;
    if (st.status === "saved")
      return (
        <span className="ps-save ps-save-ok">
          <Check size={13} /> Saved {st.at ? st.at.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : ""}
        </span>
      );
    return <span className="ps-save ps-save-idle">Changes save automatically</span>;
  };

  if (loading) {
    return (
      <div className="ps-loading">
        <Loader2 size={20} className="ps-spin" />
        <span>Loading procurement schedule...</span>
      </div>
    );
  }

  return (
    <div className="ps-page">
      <div className="ps-head">
        <div>
          <h2 className="ps-head-title">Price Schedule</h2>
          <p className="ps-head-sub">
            {jobNumber || schedule?.job_number}
            {(jobTitle || items.length > 0) && <> — {jobTitle || items.map((i) => i.item_name).join(", ")}</>}
          </p>
        </div>
        <button type="button" className="ps-btn ps-btn-outline" onClick={handleDownloadExcel} disabled={downloadingExcel}>
          {downloadingExcel ? <Loader2 size={16} className="ps-spin" /> : <Download size={16} />}
          {downloadingExcel ? "Generating..." : "Download Excel"}
        </button>
      </div>

      {error && (
        <div className="ps-alert-wrap" onClick={() => setError("")}>
          <Alert type="error">{error}</Alert>
        </div>
      )}
      {successMsg && <Alert type="success">{successMsg}</Alert>}

      {winnerIds.length > 0 && (
        <div className="ps-winner-banner">
          <Trophy size={18} />
          <span>Selected Supplier(s):</span>
          {suppliers
            .filter((s) => winnerIds.includes(Number(s.id)))
            .map((s, i) => (
              <strong key={s.id}>
                {i > 0 && ", "}
                {s.name} (Rs. {money(s.quoted_price)})
              </strong>
            ))}
        </div>
      )}

      {ranked.length > 0 && (
        <div className="ps-summary">
          <div className="ps-summary-title">Price comparison · lowest to highest</div>
          <div className="ps-summary-scroll">
            <table className="ps-summary-table">
              <thead>
                <tr>
                  <th>Rank</th>
                  <th>Supplier</th>
                  <th>Response</th>
                  <th className="ps-right">Total (Rs.)</th>
                  <th className="ps-right">Difference</th>
                </tr>
              </thead>
              <tbody>
                {ranked.map((s, i) => (
                  <tr key={s.id} className={`${Number(s.id) === Number(lowestId) ? "ps-summary-lowest" : ""} ${accentClass ? "ps-summary-accent" : ""}`} style={accentStyle(s.id)}>
                    <td>{i + 1}</td>
                    <td>
                      <button
                        type="button"
                        className={`ps-link ${accentClass ? "ps-link-accent" : ""}`}
                        onClick={() => document.getElementById(`ps-card-${s.id}`)?.scrollIntoView({ behavior: "smooth", block: "start" })}
                      >
                        {s.name}
                      </button>
                    </td>
                    <td>
                      <span className={`ps-pill ps-pill-${responses[s.id].tone}`}>{responses[s.id].label}</span>
                    </td>
                    <td className="ps-right ps-num">{money(totals[s.id])}</td>
                    <td className="ps-right ps-num">
                      {Number(s.id) === Number(lowestId)
                        ? <span className="ps-lowest-tag">Lowest</span>
                        : sameAsLowest(s.id)
                          ? <span className="ps-same-tag">Same price</span>
                          : `+ ${money(totals[s.id] - lowestTotal)}`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {sentToTec && (
        <div className="ps-lock-banner">
          <Lock size={16} />
          <div>
            <strong>Sent to TEC Board{tecSchedule?.sentAt ? ` on ${formatDisplayDate(tecSchedule.sentAt)}` : ""}</strong>
            <span>The price schedule is read-only while the TEC Board evaluates it.</span>
          </div>
        </div>
      )}

      {suppliers.map((supplier) => {
        if (sentToTec) return renderReadOnlyCard(supplier);
        const sid = supplier.id;
        const entry = entries[sid] || buildEntry(supplier);
        const received = !!entry.quotationReceived;
        const response = responses[sid];
        const isWinner = winnerIds.includes(Number(sid));
        const isLowest = Number(sid) === Number(lowestId);
        const total = totals[sid] || 0;
        const minDate = supplier.request_sent_at ? toISODate(supplier.request_sent_at) : undefined;
        const dErr = dateError(sid, entry.submissionDate);
        const docs = supplier.documents || [];

        return (
          <section
            key={sid}
            id={`ps-card-${sid}`}
            className={`ps-card ${accentClass} ${received ? "" : "ps-card-muted"} ${isWinner ? "ps-card-winner" : isLowest ? "ps-card-lowest" : ""} ${highlightId === Number(sid) ? "ps-card-focus" : ""}`}
            style={accentStyle(sid)}
          >
            <header className="ps-card-head">
              <div className="ps-card-id">
                <span className="ps-avatar">{String(supplier.name || "?").charAt(0).toUpperCase()}</span>
                <div className="ps-card-name">
                  <div className="ps-card-name-row">
                    <strong>{supplier.name}</strong>
                    <span className={`ps-pill ps-pill-${response.tone}`}>{response.label}</span>
                    {supplier.online_submission && received && <span className="ps-pill ps-pill-online"><Globe size={12} /> Online</span>}
                    {isWinner && <span className="ps-pill ps-pill-success"><Trophy size={12} /> Selected</span>}
                    {isLowest && !isWinner && <span className="ps-pill ps-pill-lowest">Lowest Price</span>}
                  </div>
                  <span className="ps-card-email">{supplier.email}</span>
                </div>
              </div>
              <div className="ps-card-total">
                <span className="ps-card-total-label">Total Quoted</span>
                <span className="ps-card-total-value">{received && total > 0 ? `Rs. ${money(total)}` : "—"}</span>
                {renderSaveStatus(sid)}
              </div>
            </header>

            {received && <OnlineSubmission info={supplier.online_submission} />}

            <div className="ps-card-bar">
              <label className={`ps-switch ${sentToTec ? "disabled" : ""}`}>
                <input
                  type="checkbox"
                  checked={received}
                  disabled={sentToTec}
                  onChange={(e) => toggleReceived(sid, e.target.checked)}
                />
                <span className="ps-switch-track"><span className="ps-switch-thumb" /></span>
                <span className="ps-switch-label">Quotation received</span>
              </label>

              {received && (
                <div className="ps-field ps-field-date">
                  <label htmlFor={`ps-date-${sid}`}>Received on *</label>
                  <input
                    id={`ps-date-${sid}`}
                    type="date"
                    className={`ps-input ${dErr ? "ps-input-error" : ""}`}
                    value={entry.submissionDate}
                    min={minDate}
                    max={todayISO()}
                    disabled={sentToTec}
                    onChange={(e) => updateEntry(sid, { submissionDate: e.target.value })}
                  />
                </div>
              )}

              <div className="ps-card-dates">
                <span><CalendarClock size={13} /> Sent {formatDisplayDate(supplier.request_sent_at)}</span>
                <span><CalendarClock size={13} /> Deadline {formatDisplayDate(supplier.submission_deadline)}</span>
              </div>
            </div>

            {received && dErr && <div className="ps-inline-error"><AlertTriangle size={14} /> {dErr}</div>}
            {received && !dErr && response.key === "late" && (
              <div className="ps-inline-warn">
                <AlertTriangle size={14} /> Received after the deadline. It will be listed under “Late” in the price schedule.
              </div>
            )}

            {!received ? (
              <div className="ps-empty-note">
                {response.key === "no-response"
                  ? "No quotation received before the deadline. This supplier is listed under “Not Quoted” in the price schedule."
                  : "Waiting for this supplier's quotation. Turn on “Quotation received” when it arrives to enter prices and attach documents."}
              </div>
            ) : (
              <>
                <div className="ps-table-wrap">
                  <table className="ps-item-table">
                    <thead>
                      <tr>
                        <th>Item</th>
                        <th>Qty</th>
                        <th>Unit Price (Rs.)</th>
                        <th>VAT Registered</th>
                        <th>VAT %</th>
                        <th className="ps-right">Total (Rs.)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {items.map((item) => {
                        const p = itemPrices[sid]?.[item.id] || buildItemPrice(null, item);
                        const qty = parseFloat(p.quantity) || parseFloat(item.quantity) || 1;
                        const rowTotal = (parseFloat(p.unitPrice) || 0) * qty;
                        const qtyChanged = Number(p.quantity) !== Number(item.quantity);
                        const noPrice = !(parseFloat(p.unitPrice) > 0);
                        return [
                          <tr key={`${item.id}-main`} className="ps-item-main">
                            <td>
                              <div className="ps-item-name">{item.item_name}</div>
                              {item.item_description && <div className="ps-item-desc">{item.item_description}</div>}
                            </td>
                            <td>
                              <input
                                type="number"
                                min="1"
                                className={`ps-input ps-input-qty ${qtyChanged ? "ps-input-warn" : ""}`}
                                value={p.quantity}
                                disabled={sentToTec}
                                onChange={(e) => updateItem(sid, item.id, { quantity: e.target.value })}
                              />
                              {qtyChanged && <div className="ps-field-note">Requested {item.quantity}</div>}
                            </td>
                            <td>
                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                placeholder="0.00"
                                className={`ps-input ps-input-price ${noPrice ? "ps-input-empty" : ""}`}
                                value={p.unitPrice}
                                disabled={sentToTec}
                                onChange={(e) => updateItem(sid, item.id, { unitPrice: e.target.value })}
                              />
                            </td>
                            <td>
                              <label className="ps-check">
                                <input
                                  type="checkbox"
                                  checked={!!p.vatReceived}
                                  disabled={sentToTec}
                                  onChange={(e) => updateItem(sid, item.id, { vatReceived: e.target.checked })}
                                  aria-label="VAT registered"
                                />
                              </label>
                            </td>
                            <td>
                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                className="ps-input ps-input-vat"
                                value={p.vatReceived ? p.vatPercentage : ""}
                                placeholder="—"
                                disabled={sentToTec || !p.vatReceived}
                                onChange={(e) => updateItem(sid, item.id, { vatPercentage: e.target.value })}
                              />
                            </td>
                            <td className="ps-right ps-num ps-row-total">{rowTotal > 0 ? money(rowTotal) : "—"}</td>
                          </tr>,
                          <tr key={`${item.id}-details`} className="ps-item-details">
                            <td colSpan={6}>
                              <div className="ps-details-grid">
                                <div className="ps-field">
                                  <label>Brand / Trade Name</label>
                                  <input
                                    type="text"
                                    className="ps-input"
                                    placeholder="e.g. Sony"
                                    value={p.brand}
                                    disabled={sentToTec}
                                    onChange={(e) => updateItem(sid, item.id, { brand: e.target.value })}
                                  />
                                </div>
                                <div className="ps-field">
                                  <label>Model</label>
                                  <input
                                    type="text"
                                    className="ps-input"
                                    placeholder="e.g. ICD-UX570"
                                    value={p.model}
                                    disabled={sentToTec}
                                    onChange={(e) => updateItem(sid, item.id, { model: e.target.value })}
                                  />
                                </div>
                                <div className="ps-field">
                                  <label>Country of Origin</label>
                                  <input
                                    type="text"
                                    className="ps-input"
                                    placeholder="e.g. Japan"
                                    value={p.countryOfOrigin}
                                    disabled={sentToTec}
                                    onChange={(e) => updateItem(sid, item.id, { countryOfOrigin: e.target.value })}
                                  />
                                </div>
                              </div>
                            </td>
                          </tr>,
                        ];
                      })}
                    </tbody>
                    <tfoot>
                      <tr>
                        <td colSpan={5} className="ps-right">Grand Total</td>
                        <td className="ps-right ps-num">{total > 0 ? `Rs. ${money(total)}` : "—"}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>

                <div className="ps-card-lower">
                  <div className="ps-field ps-field-grow">
                    <label htmlFor={`ps-notes-${sid}`}>Evaluation Notes</label>
                    <textarea
                      id={`ps-notes-${sid}`}
                      className="ps-input ps-textarea"
                      rows={4}
                      placeholder="Warranty, validity period, delivery time, remarks..."
                      value={entry.evaluationResult}
                      disabled={sentToTec}
                      onChange={(e) => updateEntry(sid, { evaluationResult: e.target.value })}
                    />
                  </div>

                  <div className="ps-field ps-docs">
                    <label>Quotation Documents</label>
                    {!sentToTec && (
                      <div
                        className={`ps-drop ${dragOver === sid ? "over" : ""}`}
                        onDragOver={(e) => {
                          e.preventDefault();
                          setDragOver(sid);
                        }}
                        onDragLeave={() => setDragOver(null)}
                        onDrop={(e) => {
                          e.preventDefault();
                          setDragOver(null);
                          handleFiles(sid, e.dataTransfer.files);
                        }}
                        onClick={() => fileRefs.current[sid]?.click()}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") fileRefs.current[sid]?.click();
                        }}
                      >
                        <input
                          type="file"
                          multiple
                          hidden
                          ref={(el) => (fileRefs.current[sid] = el)}
                          onChange={(e) => handleFiles(sid, e.target.files)}
                        />
                        {uploading[sid] ? (
                          <><Loader2 size={18} className="ps-spin" /> Uploading…</>
                        ) : (
                          <>
                            <Upload size={18} />
                            <span><strong>Drop files</strong> or click to browse</span>
                            <small>PDF, Word, Excel, images and other documents · max 20 MB each</small>
                          </>
                        )}
                      </div>
                    )}
                    {docs.length > 0 ? (
                      <ul className="ps-doc-list">
                        {docs.map((doc) => {
                          const Icon = fileIcon(doc.original_name, doc.file_type);
                          return (
                            <li key={doc.id} className="ps-doc">
                              <Icon size={16} />
                              <a href="#" onClick={(e) => { e.preventDefault(); openQuotationDocument(doc); }} title={doc.original_name}>
                                {doc.original_name || "Document"}
                              </a>
                              {!sentToTec && (
                                <button type="button" className="ps-doc-remove" title="Remove" onClick={() => removeDocument(sid, doc)}>
                                  <X size={14} />
                                </button>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    ) : (
                      sentToTec && <span className="ps-muted">No documents attached</span>
                    )}
                  </div>
                </div>
              </>
            )}
          </section>
        );
      })}

      {suppliers.length === 0 && (
        <div className="ps-empty">No suppliers linked to this job</div>
      )}

      <section className="ps-tec">
        <header className="ps-tec-head">
          <ShieldCheck size={20} />
          <div>
            <h3>TEC Board Evaluation</h3>
            <p>Technical Evaluation Committee review and decision</p>
          </div>
        </header>

        <div className="ps-tec-body">
          {sentToTec && tecSchedule ? (
            <div className="ps-tec-sent">
              <div className="ps-tec-sent-row">
                <span className={`ps-pill ${getTecStatusConfig(tecSchedule.status).cls}`}>
                  {getTecStatusConfig(tecSchedule.status).label}
                </span>
                {tecSchedule.sentAt && <span className="ps-muted">Sent {formatDisplayDate(tecSchedule.sentAt)}</span>}
              </div>
              <p className="ps-muted">
                <Lock size={13} />{" "}
                {tecSchedule.status === "APPROVED"
                  ? "The TEC Board agreed on the recommended suppliers. The schedule stays locked."
                  : `The price schedule is locked while it is with the TEC Board${tecSchedule.round > 1 ? ` (round ${tecSchedule.round})` : ""}.`}
              </p>
              {tecSchedule.status === "PENDING" && tecSchedule.activeMemberCount > 0 && (
                <p className="ps-muted">
                  {(tecSchedule.memberDecisions || []).filter((d) => d.decision).length} of {tecSchedule.activeMemberCount} TEC members have submitted their evaluation.
                </p>
              )}
              {tecSchedule.notes && (
                <div className="ps-tec-notes">
                  <strong>Notes:</strong> {tecSchedule.notes}
                </div>
              )}
            </div>
          ) : (
            <>
              {tecSchedule && (
                <div className="ps-tec-returned">
                  <div className="ps-tec-sent-row">
                    <span className={`ps-pill ${getTecStatusConfig(tecSchedule.status).cls}`}>
                      {getTecStatusConfig(tecSchedule.status).label}
                    </span>
                    {tecSchedule.decidedAt && <span className="ps-muted">Decided {formatDisplayDate(tecSchedule.decidedAt)}</span>}
                  </div>
                  <strong>
                    {tecSchedule.status === "RETURNED"
                      ? "The TEC Board needs the following before it can recommend a supplier:"
                      : tecSchedule.status === "REJECTED"
                        ? "The TEC Board did not recommend any supplier. Call fresh quotations, update the schedule and resubmit."
                        : "The TEC Board asked for clarification. Update the schedule and resubmit."}
                  </strong>
                  {(tecSchedule.outcome?.actions || []).length > 0 && (
                    <ul className="ps-tec-actions-list">
                      {tecSchedule.outcome.actions.map((a) => (
                        <li key={`${a.requestItemId}_${a.supplierId}`}>
                          <strong>{a.decision === "RECALL" ? "Recall" : "Call sample"}</strong> — {a.supplierName}, {a.itemName}
                          {a.remarks ? <span className="ps-muted"> ({a.remarks})</span> : null}
                        </li>
                      ))}
                    </ul>
                  )}
                  {tecSchedule.notes && (
                    <div className="ps-tec-notes">
                      <strong>TEC remarks:</strong> {tecSchedule.notes}
                    </div>
                  )}
                  <p className="ps-muted">The schedule is unlocked. Update the quotations, then resubmit it below.</p>
                </div>
              )}
              <div className="ps-tec-stats">
                <div><span>{suppliers.length}</span>Invited</div>
                <div><span>{receivedList.length}</span>Received</div>
                <div><span>{suppliers.length - receivedList.length}</span>Not received</div>
                <div><span>{ranked[0] ? `Rs. ${money(lowestTotal)}` : "—"}</span>{lowestId ? `Lowest · ${ranked[0].name}` : ranked[0] ? `Same price · ${tiedCount} suppliers` : "Lowest"}</div>
              </div>

              <ul className="ps-checklist">
                {checklist.map((c, i) => (
                  <li key={i} className={c.ok ? "ok" : ""}>
                    {c.ok ? <CheckCircle2 size={18} /> : <Circle size={18} />}
                    <div>
                      <span>{c.label}</span>
                      {!c.ok && c.hint && <small>{c.hint}</small>}
                    </div>
                  </li>
                ))}
              </ul>

              <div className="ps-tec-actions">
                <button type="button" className="ps-btn ps-btn-outline" onClick={handleDownloadExcel} disabled={downloadingExcel}>
                  <Download size={16} /> Review Excel
                </button>
                <button
                  type="button"
                  className="ps-btn ps-btn-primary"
                  onClick={handleSendToTecBoard}
                  disabled={!readyForTec || sendingToTec}
                  title={readyForTec ? "" : "Complete the checklist first"}
                >
                  {sendingToTec ? <Loader2 size={16} className="ps-spin" /> : <ShieldCheck size={16} />}
                  {sendingToTec ? "Sending…" : tecSchedule ? "Resubmit to TEC Board" : "Send to TEC Board"}
                </button>
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
