import { useState, useEffect, useMemo, useCallback } from "react";
import { useSearchParams, useNavigate, Link } from "react-router-dom";
import {
  ShieldCheck, ArrowLeft, Download, FileSpreadsheet, CheckCircle2, XCircle, RotateCcw,
  FlaskConical, Users, AlertTriangle, Clock, Inbox, Loader2, Save, Send, Pencil,
  Award, History, Scale, Info, Hourglass, ClipboardList,
} from "lucide-react";
import { JobDocuments } from "../components/RequestDocuments";
import Alert from "../components/Alert";
import { dialog } from "../utils/dialog";
import {
  getTecSchedule,
  getEvaluation,
  saveEvaluationDraft,
  submitEvaluation,
  reopenEvaluation,
  getMyTecQueue,
  getMyTecHistory,
  downloadTecReport,
  downloadCommitteeReport,
  generateCommitteeReport,
} from "../api/tecBoardEndpoints";
import {
  getQuotationSchedule,
  getQuotationDocumentUrl,
  downloadQuotationExcel,
} from "../api/quotationEndpoints";
import "./TecEvaluation.css";

const DECISIONS = [
  { value: "RECOMMENDED", label: "Recommend", Icon: CheckCircle2 },
  { value: "REJECTED", label: "Reject", Icon: XCircle },
  { value: "RECALL", label: "Recall", Icon: RotateCcw },
  { value: "CALL_SAMPLE", label: "Call sample", Icon: FlaskConical },
];
const LABEL = {
  RECOMMENDED: "Recommended",
  REJECTED: "Rejected",
  RECALL: "Recall",
  CALL_SAMPLE: "Call Sample",
  NOT_QUOTED: "Not Quoted",
};
const NEEDS_REASON = ["REJECTED", "RECALL", "CALL_SAMPLE"];
const ACTIONS = ["RECALL", "CALL_SAMPLE"];

const money = (v) =>
  `Rs. ${Number(v || 0).toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fmtDate = (d) =>
  d ? new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "—";
const initials = (name) =>
  (name || "?").split(" ").filter(Boolean).map((p) => p[0]).join("").slice(0, 2).toUpperCase();

const saveBlob = (res, filename) => {
  const blob = new Blob([res.data], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.URL.revokeObjectURL(url);
};

export const tecStatusPill = (status) => {
  const map = {
    PENDING: { label: "In evaluation", cls: "amber" },
    APPROVED: { label: "Recommended", cls: "green" },
    REJECTED: { label: "All rejected", cls: "red" },
    RETURNED: { label: "Returned for action", cls: "purple" },
    CLARIFICATION_REQUESTED: { label: "Clarification", cls: "purple" },
  };
  return map[status] || { label: status, cls: "gray" };
};

function QueueOverview({ onOpen }) {
  const [queue, setQueue] = useState([]);
  const [historyCount, setHistoryCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const [q, h] = await Promise.all([getMyTecQueue(), getMyTecHistory().catch(() => ({ data: [] }))]);
        setQueue(Array.isArray(q.data) ? q.data : []);
        setHistoryCount(Array.isArray(h.data) ? h.data.length : 0);
      } catch (err) {
        setError(err.response?.data?.message || "Failed to load your TEC schedules");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const toStart = queue.filter((s) => s.myState !== "SUBMITTED");
  const conflicts = queue.filter((s) => s.myState === "SUBMITTED" && s.conflictCount > 0);
  const waiting = queue.filter((s) => s.myState === "SUBMITTED" && s.conflictCount === 0);
  const actionList = [...conflicts, ...toStart];

  return (
    <>
      {error && <Alert type="error" onClose={() => setError("")}>{error}</Alert>}
      <div className="tev-stats">
        <div className="tev-stat accent-amber">
          <div className="tev-stat-icon tone-amber"><Inbox size={20} /></div>
          <div><div className="tev-stat-value">{toStart.length}</div><div className="tev-stat-label">To evaluate</div></div>
        </div>
        <div className="tev-stat accent-red">
          <div className="tev-stat-icon tone-red"><AlertTriangle size={20} /></div>
          <div><div className="tev-stat-value">{conflicts.length}</div><div className="tev-stat-label">Decisions differ</div></div>
        </div>
        <div className="tev-stat accent-blue">
          <div className="tev-stat-icon tone-blue"><Hourglass size={20} /></div>
          <div><div className="tev-stat-value">{waiting.length}</div><div className="tev-stat-label">Waiting on others</div></div>
        </div>
        <Link to="/tec-history" className="tev-stat accent-green" style={{ textDecoration: "none" }}>
          <div className="tev-stat-icon tone-green"><History size={20} /></div>
          <div><div className="tev-stat-value">{historyCount}</div><div className="tev-stat-label">Completed</div></div>
        </Link>
      </div>

      <div className="tev-card">
        <div className="tev-card-head">
          <div>
            <h2 className="tev-card-title"><ClipboardList size={18} /> Schedules that need you</h2>
            <p className="tev-card-sub">Open a schedule to enter your decision for every supplier and item.</p>
          </div>
        </div>
        {loading ? (
          <div className="tev-loading"><Loader2 size={18} className="tev-spin" /> Loading…</div>
        ) : actionList.length === 0 ? (
          <div className="tev-empty">
            <CheckCircle2 size={34} color="var(--success-solid)" />
            <strong>You're all caught up</strong>
            <span>New procurement schedules will appear here as soon as Supply Branch sends them.</span>
          </div>
        ) : (
          <div className="tev-list">
            {actionList.map((s) => <QueueRow key={s.scheduleId} s={s} onOpen={onOpen} />)}
          </div>
        )}
      </div>

      {waiting.length > 0 && (
        <div className="tev-card">
          <div className="tev-card-head">
            <h2 className="tev-card-title"><Hourglass size={18} /> Submitted — waiting for other members</h2>
          </div>
          <div className="tev-list">
            {waiting.map((s) => <QueueRow key={s.scheduleId} s={s} onOpen={onOpen} />)}
          </div>
        </div>
      )}
    </>
  );
}

export function QueueRow({ s, onOpen }) {
  const pct = s.assignedCount ? Math.round((s.submittedCount / s.assignedCount) * 100) : 0;
  const conflict = s.conflictCount > 0;
  const needs = s.myState !== "SUBMITTED";
  const rowState = conflict ? "conflict" : s.myState === "SUBMITTED" ? "submitted" : s.myState === "DRAFT" ? "draft" : "new";
  return (
    <button
      type="button"
      className={`tev-row state-${rowState}`}
      onClick={() => onOpen(s.scheduleId)}
    >
      <div>
        <div className="tev-row-title">
          {s.unread && <span className="tev-dot-new" title="New" />}
          {s.jobNumber}
          {s.round > 1 && <span className="tev-pill blue">Round {s.round}</span>}
        </div>
        <div className="tev-row-meta">
          {s.procurementMethod || "—"} · {s.itemCount} item{s.itemCount !== 1 ? "s" : ""} · {s.quoteCount} quotation{s.quoteCount !== 1 ? "s" : ""} · sent {fmtDate(s.sentAt)}{s.sentBy ? ` by ${s.sentBy}` : ""}
        </div>
      </div>
      <div>
        {conflict ? (
          <span className="tev-pill red"><AlertTriangle size={12} /> {s.conflictCount} line{s.conflictCount !== 1 ? "s" : ""} differ</span>
        ) : s.myState === "SUBMITTED" ? (
          <span className="tev-pill green"><CheckCircle2 size={12} /> You submitted</span>
        ) : s.myState === "DRAFT" ? (
          <span className="tev-pill blue"><Pencil size={12} /> Draft saved</span>
        ) : (
          <span className="tev-pill amber"><Clock size={12} /> Not started</span>
        )}
      </div>
      <div className="tev-progress">
        <div className="tev-progress-bar"><span className={pct === 100 ? "full" : ""} style={{ width: `${Math.max(pct, 4)}%` }} /></div>
        <div className="tev-progress-text">{s.submittedCount} of {s.assignedCount} members submitted</div>
      </div>
      <span className={`tev-btn tev-btn-sm ${conflict ? "tev-btn-danger" : needs ? "tev-btn-primary" : "tev-btn-outline"}`}>
        {conflict ? "Review" : needs ? (s.myState === "DRAFT" ? "Continue" : "Evaluate") : "View"}
      </span>
    </button>
  );
}

function EvaluationView({ scheduleId, user, onBack }) {
  const [data, setData] = useState(null);
  const [quote, setQuote] = useState(null);
  const [entries, setEntries] = useState({});
  const [remarks, setRemarks] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [errors, setErrors] = useState([]);
  const [toast, setToast] = useState("");

  const flash = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3000);
  };

  const apply = useCallback((d) => {
    setData(d);
    const mine = d.me?.decisions || {};
    const base = Object.keys(mine).length === 0 && d.me?.previous ? d.me.previous : mine;
    setEntries(JSON.parse(JSON.stringify(base)));
    setRemarks(d.me?.remarks || "");
    setErrors([]);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await getEvaluation(scheduleId);
      apply(res.data);
      const q = await getQuotationSchedule(res.data.schedule.jobId).catch(() => null);
      setQuote(q?.data || null);
    } catch (err) {
      setError(err.response?.data?.message || "Failed to load the evaluation");
    } finally {
      setLoading(false);
    }
  }, [scheduleId, apply]);

  useEffect(() => { load(); }, [load]);

  const lines = data?.lines || [];
  const evaluable = useMemo(() => lines.filter((l) => l.evaluable), [lines]);
  const editable = !!data?.canEdit && data?.me?.state !== "SUBMITTED";
  const others = (data?.members || []).filter((m) => !m.isMe && m.state === "SUBMITTED");
  const conflictSet = new Set(data?.conflicts || []);

  const setDecision = (line, value) => {
    setEntries((prev) => {
      const next = { ...prev };
      const current = next[line.key]?.decision || "";
      const chosen = current === value ? "" : value;
      if (chosen === "RECOMMENDED") {
        evaluable
          .filter((l) => l.requestItemId === line.requestItemId && l.key !== line.key)
          .forEach((l) => {
            const d = next[l.key]?.decision;
            if (d === "RECOMMENDED" || ACTIONS.includes(d)) next[l.key] = { ...next[l.key], decision: "" };
          });
      }
      next[line.key] = { remarks: "", ...(next[line.key] || {}), decision: chosen };
      return next;
    });
  };

  const setRemark = (line, value) =>
    setEntries((prev) => ({ ...prev, [line.key]: { decision: "", ...(prev[line.key] || {}), remarks: value } }));

  const recommendedIn = (itemId) =>
    evaluable.find((l) => l.requestItemId === itemId && entries[l.key]?.decision === "RECOMMENDED");

  const validate = () => {
    const list = [];
    for (const item of data.items) {
      for (const l of evaluable.filter((x) => x.requestItemId === item.id)) {
        const e = entries[l.key];
        if (!e?.decision) list.push(`${item.name} — ${l.supplierName}: select a decision`);
        else if (NEEDS_REASON.includes(e.decision) && !String(e.remarks || "").trim()) {
          list.push(`${item.name} — ${l.supplierName}: give a reason for ${LABEL[e.decision]}`);
        }
      }
    }
    return list;
  };

  const payload = () => ({
    decisions: evaluable
      .filter((l) => entries[l.key]?.decision)
      .map((l) => ({
        requestItemId: l.requestItemId,
        supplierId: l.supplierId,
        decision: entries[l.key].decision,
        remarks: entries[l.key].remarks || "",
      })),
    remarks,
  });

  const handleSaveDraft = async () => {
    setBusy("draft");
    setError("");
    try {
      const res = await saveEvaluationDraft(scheduleId, payload());
      apply(res.data);
      flash("Draft saved");
    } catch (err) {
      setError(err.response?.data?.message || "Failed to save draft");
    } finally {
      setBusy("");
    }
  };

  const handleSubmit = async () => {
    const list = validate();
    setErrors(list);
    if (list.length) {
      window.scrollTo({ top: document.body.scrollHeight, behavior: "smooth" });
      return;
    }
    const ok = await dialog.confirm(
      `Your decisions for ${evaluable.length} supplier line${evaluable.length !== 1 ? "s" : ""} will be shared with the other TEC members. When every member has submitted the same decisions, the evaluation is finalized automatically.`,
      { title: "Submit your evaluation?", confirmText: "Submit evaluation" }
    );
    if (!ok) return;
    setBusy("submit");
    setError("");
    try {
      const res = await submitEvaluation(scheduleId, payload());
      apply(res.data);
      const d = res.data;
      if (d.schedule.status !== "PENDING") flash("All members agreed — evaluation finalized");
      else if (d.conflicts.length) flash("Submitted — some decisions differ from other members");
      else flash("Evaluation submitted");
    } catch (err) {
      setError(err.response?.data?.message || "Failed to submit evaluation");
    } finally {
      setBusy("");
    }
  };

  const handleReopen = async () => {
    const ok = await dialog.confirm(
      "Your submission will move back to draft so you can change it. Submit again when you are done.",
      { title: "Revise your evaluation?", tone: "warning", confirmText: "Revise" }
    );
    if (!ok) return;
    setBusy("reopen");
    try {
      const res = await reopenEvaluation(scheduleId);
      apply(res.data);
    } catch (err) {
      setError(err.response?.data?.message || "Failed to reopen evaluation");
    } finally {
      setBusy("");
    }
  };

  const download = async (kind) => {
    setBusy(kind);
    setError("");
    try {
      const s = data.schedule;
      const safe = String(s.jobNumber).replace(/[^\w-]+/g, "_");
      if (kind === "quote") saveBlob(await downloadQuotationExcel(s.jobId), `procurement_schedule_${safe}.xlsx`);
      if (kind === "tec") saveBlob(await downloadTecReport(s.id), `TEC-Report-${safe}.xlsx`);
      if (kind === "committee") saveBlob(await downloadCommitteeReport(s.id), `committee-report-${safe}.xlsx`);
    } catch {
      setError("Download failed");
    } finally {
      setBusy("");
    }
  };

  const retryReport = async () => {
    setBusy("generate");
    setError("");
    try {
      await generateCommitteeReport(data.schedule.id, {});
      await load();
      flash("Committee report generated");
    } catch (err) {
      setError(err.response?.data?.message || "Failed to generate committee report");
    } finally {
      setBusy("");
    }
  };

  if (loading) {
    return <div className="tev-loading"><Loader2 size={18} className="tev-spin" /> Loading evaluation…</div>;
  }
  if (!data) {
    return (
      <>
        {error && <Alert type="error">{error}</Alert>}
        <button type="button" className="tev-btn tev-btn-outline" onClick={onBack}><ArrowLeft size={16} /> Back</button>
      </>
    );
  }

  const s = data.schedule;
  const outcome = s.outcome;
  const pill = tecStatusPill(s.status);
  const me = data.me;
  const finalized = s.status !== "PENDING";
  const report = data.committeeReport;

  const steps = [
    { title: "Schedule received", sub: fmtDate(s.sentAt), state: "done" },
    {
      title: "Member evaluation",
      sub: `${data.progress.submitted} of ${data.progress.assigned} submitted`,
      state: data.progress.allSubmitted || finalized ? "done" : "current",
    },
    {
      title: "Panel agreement",
      sub: finalized ? `Agreed ${fmtDate(s.decidedAt)}` : data.conflicts.length ? `${data.conflicts.length} line(s) differ` : "Waiting",
      state: finalized ? "done" : data.conflicts.length ? "warn" : data.progress.allSubmitted ? "current" : "",
    },
    {
      title: "Committee report",
      sub: report ? `${report.committeeType} · ${String(report.status).replace(/_/g, " ").toLowerCase()}` : s.status === "APPROVED" ? "Not generated" : "—",
      state: report ? "done" : s.status === "APPROVED" ? "warn" : "",
    },
  ];

  const quoteSuppliers = quote?.suppliers || [];

  return (
    <>
      <div className="tev-hero">
        <div className="tev-hero-main">
          <button type="button" className="tev-back" onClick={onBack}><ArrowLeft size={14} /> All schedules</button>
          <h1>{s.jobNumber}</h1>
          <p>Sent {fmtDate(s.sentAt)}{s.sentBy ? ` by ${s.sentBy}` : ""}</p>
          <div className="tev-hero-tags">
            <span className="tev-pill">{s.procurementMethod || "—"}</span>
            {s.round > 1 && <span className="tev-pill">Round {s.round}</span>}
            <span className={`tev-pill hero-${pill.cls}`}>{pill.label}</span>
            {me && (
              <span className={`tev-pill hero-${me.state === "SUBMITTED" ? "green" : me.state === "DRAFT" ? "blue" : "amber"}`}>
                You: {me.state === "SUBMITTED" ? "Submitted" : me.state === "DRAFT" ? "Draft" : "Not started"}
              </span>
            )}
          </div>
        </div>
        <div className="tev-hero-actions">
          <button type="button" className="tev-btn tev-btn-ghost-light" onClick={() => download("quote")} disabled={!!busy}>
            <Download size={15} /> Schedule Excel
          </button>
          <button type="button" className="tev-btn tev-btn-ghost-light" onClick={() => download("tec")} disabled={!!busy}>
            <FileSpreadsheet size={15} /> TEC report
          </button>
          {report && (
            <button type="button" className="tev-btn tev-btn-ghost-light" onClick={() => download("committee")} disabled={!!busy}>
              <Award size={15} /> Committee report
            </button>
          )}
        </div>
      </div>

      {error && <Alert type="error" onClose={() => setError("")}>{error}</Alert>}

      <div className="tev-card">
        <div className="tev-steps">
          {steps.map((st, i) => (
            <div key={st.title} className={`tev-step ${st.state}`}>
              <div className="tev-step-dot">{st.state === "done" ? <CheckCircle2 size={16} /> : i + 1}</div>
              <div>
                <div className="tev-step-title">{st.title}</div>
                <div className="tev-step-sub">{st.sub}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {s.status === "APPROVED" && (
        <div className="tev-banner green">
          <Award size={22} />
          <div className="tev-banner-body">
            <h3>All members agreed — suppliers recommended</h3>
            <p>
              Recommended total {money(outcome?.totalRecommended)}.{" "}
              {report
                ? `The committee report was sent to the ${report.committeeType} Procurement Committee on ${fmtDate(report.generatedAt)}.`
                : outcome?.reportError
                  ? `The committee report could not be generated: ${outcome.reportError}`
                  : "The committee report has not been generated yet."}
            </p>
            {outcome?.recommended?.length > 0 && (
              <ul>
                {outcome.recommended.map((r) => (
                  <li key={`${r.requestItemId}_${r.supplierId}`}><strong>{r.itemName}</strong> — {r.supplierName} ({money(r.total)})</li>
                ))}
              </ul>
            )}
            {outcome?.notAwarded?.length > 0 && <p style={{ marginTop: "0.5rem" }}>Not awarded: {outcome.notAwarded.join(", ")}</p>}
            {!report && (
              <div className="tev-banner-actions">
                <button type="button" className="tev-btn tev-btn-success" onClick={retryReport} disabled={busy === "generate"}>
                  {busy === "generate" ? <Loader2 size={15} className="tev-spin" /> : <Award size={15} />} Generate committee report
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {s.status === "RETURNED" && (
        <div className="tev-banner amber">
          <RotateCcw size={22} />
          <div className="tev-banner-body">
            <h3>Returned to Supply Branch for action</h3>
            <p>The panel agreed that these quotations need a recall or a sample before a recommendation can be made. The assigned clerk will resubmit the schedule for a new round.</p>
            <ul>
              {(outcome?.actions || []).map((a) => (
                <li key={`${a.requestItemId}_${a.supplierId}`}>
                  <strong>{a.itemName}</strong> — {a.supplierName}: {LABEL[a.decision]}{a.remarks ? ` (${a.remarks})` : ""}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {s.status === "REJECTED" && (
        <div className="tev-banner red">
          <XCircle size={22} />
          <div className="tev-banner-body">
            <h3>No supplier recommended</h3>
            <p>The panel rejected every quotation. Supply Branch has been asked to call fresh quotations and resubmit.</p>
          </div>
        </div>
      )}

      {!finalized && data.conflicts.length > 0 && (
        <div className="tev-banner red">
          <AlertTriangle size={22} />
          <div className="tev-banner-body">
            <h3>Decisions differ on {data.conflicts.length} line{data.conflicts.length !== 1 ? "s" : ""}</h3>
            <p>Every member has submitted, but the panel must agree on each supplier before the evaluation can close. Compare the decisions below, discuss with the other members, and revise if needed.</p>
            {me?.state === "SUBMITTED" && data.canEdit && (
              <div className="tev-banner-actions">
                <button type="button" className="tev-btn tev-btn-outline" onClick={handleReopen} disabled={!!busy}>
                  <Pencil size={15} /> Revise my evaluation
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      <div className="tev-card">
        <div className="tev-card-head">
          <h2 className="tev-card-title"><ClipboardList size={18} /> Items in this procurement</h2>
        </div>
        <div className="tev-card-body">
          <div className="tev-items">
            {data.items.map((it) => (
              <div key={it.id} className="tev-item-chip">
                <strong>{it.name}</strong>
                {it.description && <span>{it.description}<br /></span>}
                <span>Qty {it.quantity}{it.requestId ? ` · ${it.requestId}` : ""}</span>
              </div>
            ))}
          </div>
          {quote?.items?.length > 0 && <div style={{ marginTop: "1rem" }}><JobDocuments items={quote.items} /></div>}
        </div>
      </div>

      <div className="tev-card">
        <div className="tev-card-head">
          <div>
            <h2 className="tev-card-title"><Scale size={18} /> Quotation comparison</h2>
            <p className="tev-card-sub">Lowest priced offer for each item is highlighted.</p>
          </div>
        </div>
        <div className="tev-table-wrap">
          <table className="tev-table">
            <thead>
              <tr>
                <th>Supplier</th>
                {data.items.map((it) => <th key={it.id} className="tev-num">{it.name}</th>)}
                <th className="tev-num">Quoted total</th>
                <th>Documents</th>
              </tr>
            </thead>
            <tbody>
              {data.suppliers.map((sup) => {
                const docs = quoteSuppliers.find((q) => Number(q.id) === sup.id)?.documents || [];
                return (
                  <tr key={sup.id}>
                    <td>
                      <strong>{sup.name}</strong>
                      <div className="tev-muted">{sup.received ? sup.email : "Quotation not received"}</div>
                    </td>
                    {data.items.map((it) => {
                      const l = lines.find((x) => x.requestItemId === it.id && x.supplierId === sup.id);
                      return (
                        <td key={it.id} className={`tev-num ${l?.isLowest ? "tev-lowest" : ""}`}>
                          {l?.evaluable ? (
                            <>
                              {money(l.total)}{l.isLowest && <span className="tev-lowest-tag">Lowest</span>}
                              <div className="tev-muted">{money(l.unitPrice)} × {l.quantity}</div>
                              {(l.brand || l.model) && <div className="tev-muted">{[l.brand, l.model].filter(Boolean).join(" ")}</div>}
                            </>
                          ) : (
                            <span className="tev-muted">—</span>
                          )}
                        </td>
                      );
                    })}
                    <td className="tev-num"><strong>{sup.total > 0 ? money(sup.total) : "—"}</strong></td>
                    <td>
                      {docs.length === 0 ? <span className="tev-muted">—</span> : docs.map((doc) => (
                        <a key={doc.id} href={getQuotationDocumentUrl(doc.id)} target="_blank" rel="noopener noreferrer" className="tev-doc" title={doc.original_name}>
                          <FileSpreadsheet size={12} /> {doc.original_name || "file"}
                        </a>
                      ))}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {(me || others.length > 0) && (
        <div className="tev-card">
          <div className="tev-card-head">
            <div>
              <h2 className="tev-card-title"><ShieldCheck size={18} /> {me ? "Your evaluation" : "Member evaluations"}</h2>
              <p className="tev-card-sub">
                {editable
                  ? "Choose one decision for every supplier. Only one supplier can be recommended per item; once you recommend one, Recall and Call sample are not available for the others."
                  : me?.state === "SUBMITTED"
                    ? `Submitted ${fmtDate(data.members.find((m) => m.isMe)?.submittedAt)}. ${finalized ? "The evaluation is closed." : "You can revise until the panel agrees."}`
                    : "Read-only."}
              </p>
            </div>
            {me?.state === "SUBMITTED" && data.canEdit && !data.conflicts.length && (
              <button type="button" className="tev-btn tev-btn-outline" onClick={handleReopen} disabled={!!busy}>
                <Pencil size={15} /> Revise
              </button>
            )}
          </div>
          <div className="tev-card-body">
            {me && Object.keys(me.decisions || {}).length === 0 && me.previous && editable && (
              <div className="tev-banner blue" style={{ marginBottom: "1rem" }}>
                <Info size={18} />
                <div className="tev-banner-body"><p>Your decisions from round {s.round - 1} are filled in. Update them for the resubmitted quotations.</p></div>
              </div>
            )}
            <div className="tev-legend">
              {DECISIONS.map(({ value, label, Icon }) => (
                <span key={value} className={`tev-dchip dec-${value}`}><Icon size={12} /> {LABEL[value]}</span>
              ))}
              <span className="tev-dchip dec-NOT_QUOTED">Not quoted</span>
            </div>
            {data.items.map((item) => {
              const itemLines = lines.filter((l) => l.requestItemId === item.id && l.quotationReceived);
              const rec = recommendedIn(item.id);
              return (
                <div key={item.id} className="tev-eval-item">
                  <div className="tev-eval-item-head">
                    <strong>{item.name}</strong>
                    <span className="tev-muted">Qty {item.quantity}{rec ? ` · recommended: ${rec.supplierName}` : ""}</span>
                  </div>
                  {itemLines.length === 0 && <div className="tev-line"><span className="tev-muted">No quotations received for this item.</span></div>}
                  {itemLines.map((l) => {
                    const entry = entries[l.key] || { decision: "", remarks: "" };
                    if (!l.evaluable) {
                      return (
                        <div key={l.key} className="tev-line disabled">
                          <div><div className="tev-line-sup">{l.supplierName}</div></div>
                          <div className="tev-muted">No price quoted</div>
                          <div><span className="tev-pill gray">Not quoted</span></div>
                        </div>
                      );
                    }
                    const blockActions = rec && rec.key !== l.key;
                    const missingReason = errors.length > 0 && NEEDS_REASON.includes(entry.decision) && !String(entry.remarks || "").trim();
                    const panelDecision = finalized ? data.consensus[l.key]?.decision : null;
                    const shown = entry.decision || panelDecision || "";
                    return (
                      <div key={l.key} className={`tev-line ${conflictSet.has(l.key) ? "conflict" : shown ? `dec-${shown}` : ""}`}>
                        <div>
                          <div className="tev-line-sup">{l.supplierName}</div>
                          <div className="tev-muted">
                            {[l.brand, l.model, l.countryOfOrigin].filter(Boolean).join(" · ") || "No brand / model given"}
                          </div>
                        </div>
                        <div>
                          <div className="tev-line-price">{money(l.total)}{l.isLowest && <span className="tev-lowest-tag">Lowest</span>}</div>
                          <div className="tev-muted">{money(l.unitPrice)} × {l.quantity}{l.vatPercentage ? ` · VAT ${l.vatPercentage}%` : ""}</div>
                        </div>
                        <div>
                          {me && (
                            <>
                              <div className="tev-seg">
                                {DECISIONS.map(({ value, label, Icon }) => (
                                  <button
                                    key={value}
                                    type="button"
                                    className={`${value} ${entry.decision === value ? "on" : ""}`}
                                    disabled={!editable || (blockActions && ACTIONS.includes(value))}
                                    title={blockActions && ACTIONS.includes(value) ? `${rec.supplierName} is already recommended for this item` : ""}
                                    onClick={() => setDecision(l, value)}
                                  >
                                    <Icon size={13} /> {label}
                                  </button>
                                ))}
                              </div>
                              {panelDecision && (
                                <div className="tev-panel-final">
                                  Panel decision: <span className={`tev-dchip dec-${panelDecision}`}>{LABEL[panelDecision]}</span>
                                </div>
                              )}
                              {(entry.decision || entry.remarks) && (
                                <input
                                  className={`tev-input tev-remark ${missingReason ? "invalid" : ""}`}
                                  placeholder={NEEDS_REASON.includes(entry.decision) ? "Reason (required)" : "Remarks (optional)"}
                                  value={entry.remarks || ""}
                                  disabled={!editable}
                                  onChange={(e) => setRemark(l, e.target.value)}
                                />
                              )}
                            </>
                          )}
                          {others.length > 0 && (
                            <div className="tev-others">
                              {others.map((m) => {
                                const d = m.decisions[l.key]?.decision;
                                if (!d) return null;
                                const differs = !!entry.decision && d !== entry.decision;
                                return (
                                  <span key={m.memberId} className={`tev-other dec-${d} ${differs ? "differs" : ""}`} title={m.decisions[l.key]?.remarks || ""}>
                                    <span className="tev-other-name">{m.name}</span> {LABEL[d]}
                                  </span>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })}

            {me && (
              <div>
                <label className="tev-muted" style={{ fontWeight: 700, display: "block", marginBottom: "0.35rem" }}>General remarks (optional)</label>
                <textarea
                  className="tev-textarea"
                  rows={3}
                  placeholder="Conditions, observations or notes for the committee…"
                  value={remarks}
                  disabled={!editable}
                  onChange={(e) => setRemarks(e.target.value)}
                />
              </div>
            )}
          </div>

          {errors.length > 0 && (
            <div className="tev-errors">
              <strong>Complete these before submitting:</strong>
              <ul>{errors.map((e) => <li key={e}>{e}</li>)}</ul>
            </div>
          )}

          {editable && (
            <div className="tev-footer">
              <span className="tev-footer-note">
                <Info size={14} /> {evaluable.filter((l) => entries[l.key]?.decision).length} of {evaluable.length} decisions made
              </span>
              <button type="button" className="tev-btn tev-btn-outline" onClick={handleSaveDraft} disabled={!!busy}>
                {busy === "draft" ? <Loader2 size={15} className="tev-spin" /> : <Save size={15} />} Save draft
              </button>
              <button type="button" className="tev-btn tev-btn-primary" onClick={handleSubmit} disabled={!!busy}>
                {busy === "submit" ? <Loader2 size={15} className="tev-spin" /> : <Send size={15} />} Submit evaluation
              </button>
            </div>
          )}
        </div>
      )}

      <div className="tev-card">
        <div className="tev-card-head">
          <div>
            <h2 className="tev-card-title"><Users size={18} /> TEC panel ({data.progress.submitted}/{data.progress.assigned} submitted)</h2>
            <p className="tev-card-sub">Every member on the panel must submit, and all decisions must match, before the evaluation closes.</p>
          </div>
        </div>
        <div className="tev-card-body">
          <div className="tev-members">
            {data.members.map((m) => (
              <div key={m.memberId} className={`tev-member ${m.isMe ? "me" : ""} state-${!m.eligible ? "inactive" : m.state === "SUBMITTED" ? "submitted" : m.state === "DRAFT" ? "draft" : "new"}`}>
                <div className="tev-avatar">{initials(m.name)}</div>
                <div style={{ minWidth: 0 }}>
                  <div className="tev-member-name">{m.name}{m.isMe ? " (you)" : ""}</div>
                  <div className="tev-member-sub">{[m.designation, m.department].filter(Boolean).join(" · ") || "TEC member"}</div>
                  <div style={{ marginTop: "0.35rem" }}>
                    {!m.eligible ? (
                      <span className="tev-pill gray">Inactive</span>
                    ) : m.state === "SUBMITTED" ? (
                      <span className="tev-pill green"><CheckCircle2 size={11} /> Submitted {fmtDate(m.submittedAt)}</span>
                    ) : m.state === "DRAFT" ? (
                      <span className="tev-pill blue"><Pencil size={11} /> Working on it</span>
                    ) : (
                      <span className="tev-pill amber"><Clock size={11} /> Not started</span>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
        {data.members.some((m) => m.state === "SUBMITTED") && evaluable.length > 0 && (
          <div className="tev-table-wrap" style={{ borderTop: "1px solid var(--gray-100)" }}>
            <table className="tev-table tev-matrix">
              <thead>
                <tr>
                  <th>Item</th>
                  <th>Supplier</th>
                  {data.members.map((m) => <th key={m.memberId} title={m.name}>{m.name}</th>)}
                  <th>Panel</th>
                </tr>
              </thead>
              <tbody>
                {evaluable.map((l) => {
                  const c = data.consensus[l.key];
                  return (
                    <tr key={l.key}>
                      <td>{l.itemName}</td>
                      <td>{l.supplierName}</td>
                      {data.members.map((m) => (
                        <td key={m.memberId}>
                          {m.state !== "SUBMITTED" ? (
                            <span className="tev-dchip dec-PENDING">Pending</span>
                          ) : m.decisions[l.key]?.decision ? (
                            <span className={`tev-dchip dec-${m.decisions[l.key].decision}`}>{LABEL[m.decisions[l.key].decision]}</span>
                          ) : (
                            <span className="tev-muted">—</span>
                          )}
                        </td>
                      ))}
                      <td>
                        {c?.agreed ? (
                          <span className={`tev-dchip solid dec-${c.decision}`}>{LABEL[c.decision]}</span>
                        ) : conflictSet.has(l.key) ? (
                          <span className="tev-dchip solid dec-DIFFERS"><AlertTriangle size={12} /> Differs</span>
                        ) : (
                          <span className="tev-dchip dec-PENDING">Waiting</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {toast && <div className="tev-toast"><CheckCircle2 size={16} /> {toast}</div>}
    </>
  );
}

export default function TecBoardDashboard({ user }) {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const scheduleParam = searchParams.get("scheduleId");
  const jobParam = searchParams.get("jobId");
  const [scheduleId, setScheduleId] = useState(scheduleParam ? Number(scheduleParam) : null);
  const [resolving, setResolving] = useState(!scheduleParam && !!jobParam);
  const [error, setError] = useState("");

  useEffect(() => {
    if (scheduleParam) {
      setScheduleId(Number(scheduleParam));
      return;
    }
    if (!jobParam) {
      setScheduleId(null);
      return;
    }
    setResolving(true);
    getTecSchedule(jobParam)
      .then((res) => {
        const ts = res.data.data || res.data;
        if (ts?.id) navigate(`/tec-board?scheduleId=${ts.id}`, { replace: true });
      })
      .catch(() => setError("This schedule could not be found"))
      .finally(() => setResolving(false));
  }, [scheduleParam, jobParam, navigate]);

  const open = (id) => navigate(`/tec-board?scheduleId=${id}`);

  return (
    <div className="tev-page">
      {!scheduleId && (
        <div className="tev-hero">
          <div className="tev-hero-icon"><ShieldCheck size={26} /></div>
          <div className="tev-hero-main">
            <h1>TEC Board</h1>
            <p>Technical Evaluation Committee — evaluate procurement schedules and agree on recommended suppliers</p>
          </div>
          <div className="tev-hero-actions">
            <Link to="/tec-history" className="tev-btn tev-btn-ghost-light" style={{ textDecoration: "none" }}>
              <History size={15} /> History
            </Link>
          </div>
        </div>
      )}
      {error && <Alert type="error" onClose={() => setError("")}>{error}</Alert>}
      {resolving ? (
        <div className="tev-loading"><Loader2 size={18} className="tev-spin" /> Opening schedule…</div>
      ) : scheduleId ? (
        <EvaluationView key={scheduleId} scheduleId={scheduleId} user={user} onBack={() => navigate("/tec-board")} />
      ) : (
        <QueueOverview onOpen={open} />
      )}
    </div>
  );
}
