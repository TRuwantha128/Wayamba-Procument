import { useState, useEffect, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  ArrowLeft, Landmark, Loader2, CheckCircle2, XCircle, HelpCircle, RefreshCw,
  Users, AlertTriangle, FileSpreadsheet, ShieldCheck, Send, Info, Download,
} from "lucide-react";
import Alert from "../components/Alert";
import { JobDocuments } from "../components/RequestDocuments";
import { getCommitteeApproval, submitCommitteeDecision, downloadCommitteeReport } from "../api/committeeReportEndpoints";
import { committeeStatusPill } from "./CommitteeHistory";
import { dialog } from "../utils/dialog";
import "./TecEvaluation.css";
import "./Committee.css";

const DECISIONS = [
  { value: "APPROVED", label: "Approve", Icon: CheckCircle2 },
  { value: "REJECTED", label: "Reject", Icon: XCircle },
  { value: "CLARIFICATION_REQUESTED", label: "Request clarification", Icon: HelpCircle },
  { value: "RECOMMEND_AMENDMENT", label: "Recommend amendment", Icon: RefreshCw },
];

const money = (v) =>
  `Rs. ${Number(v || 0).toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const fmtDate = (d) =>
  d ? new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "—";

const initials = (name) =>
  (name || "?").split(" ").filter(Boolean).map((p) => p[0]).join("").slice(0, 2).toUpperCase();

function MemberCard({ m, isMe }) {
  const pill = m.decision ? committeeStatusPill(m.decision) : null;
  return (
    <div className={`cmt-member ${m.decision ? `dec-${m.decision}` : "waiting"} ${isMe ? "me" : ""}`}>
      <div className="cmt-member-top">
        <div className="cmt-avatar">{initials(m.name)}</div>
        <div style={{ minWidth: 0 }}>
          <div className="cmt-member-name">
            {m.name} {isMe && <span className="cmt-you">You</span>}
          </div>
          <div className="cmt-member-sub">{m.designation || m.roleLabel || "Committee member"}</div>
        </div>
      </div>
      {pill
        ? <span className={`tev-pill ${pill.cls}`}>{pill.label} · {fmtDate(m.decidedAt)}</span>
        : <span className="tev-pill gray">Not decided yet</span>}
      {m.notes && <div className="cmt-member-notes">{m.notes}</div>}
    </div>
  );
}

export default function CommitteeApprovalPage({ user }) {
  const { approvalId } = useParams();
  const navigate = useNavigate();

  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [decision, setDecision] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await getCommitteeApproval(approvalId);
      const data = res.data.data || res.data;
      setDetail(data);
      setDecision(data.myDecision || "");
      setNotes(data.myNotes || "");
    } catch (err) {
      setError(err.response?.data?.message || "Failed to load the committee report");
    } finally {
      setLoading(false);
    }
  }, [approvalId]);

  useEffect(() => { load(); }, [load]);

  const handleDownload = async () => {
    setDownloading(true);
    setError("");
    try {
      const res = await downloadCommitteeReport(detail.scheduleId);
      const blob = new Blob([res.data], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `Committee-Report-${String(detail.jobNumber).replace(/[^\w-]+/g, "_")}.xlsx`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    } catch {
      setError("Failed to download the committee report");
    } finally {
      setDownloading(false);
    }
  };

  const handleSubmit = async () => {
    if (!decision) return;
    if (decision !== "APPROVED" && !notes.trim()) {
      setError("Explain this decision in the notes so Supply Branch knows what to change");
      return;
    }

    const chosen = DECISIONS.find((d) => d.value === decision);
    const consequence =
      decision === "APPROVED"
        ? `This report is approved only when every ${detail.committeeType} Committee member approves it. Once they all do, job ${detail.jobNumber} goes to the Supply Branch assistant to raise the Purchase Order.`
        : decision === "REJECTED"
        ? `Rejecting closes this report for the whole committee straight away, even if the other members have not decided. Job ${detail.jobNumber} goes back to the Supply Branch assistant.`
        : `Job ${detail.jobNumber} goes back to the Supply Branch assistant to update the schedule and send it to the TEC Board again, once the committee agrees.`;

    const ok = await dialog.confirm(consequence, {
      title: detail.myDecision
        ? `Change your decision to "${chosen?.label}"?`
        : `Submit "${chosen?.label}" for ${detail.jobNumber}?`,
      tone: decision === "APPROVED" ? "success" : decision === "REJECTED" ? "danger" : "warning",
      confirmText: detail.myDecision ? "Change my decision" : chosen?.label,
    });
    if (!ok) return;

    setSubmitting(true);
    setError("");
    setInfo("");
    try {
      const res = await submitCommitteeDecision(approvalId, decision, notes);
      const out = res.data.data || res.data;
      await load();
      if (out.finalized) {
        setInfo(
          out.status === "APPROVED"
            ? "Every member approved. The job has gone to the Supply Branch assistant for the Purchase Order."
            : "The committee has closed this report. It has gone back to the Supply Branch assistant."
        );
      } else if (out.conflict) {
        setInfo("Your decision is saved, but the members do not agree yet. Compare the decisions below and revise if needed.");
      } else {
        setInfo("Your decision is saved. The report closes once every member has decided the same way.");
      }
    } catch (err) {
      setError(err.response?.data?.message || "Failed to submit your decision");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <div className="tev-page"><div className="tev-loading"><Loader2 size={18} className="tev-spin" /> Loading report…</div></div>;
  }

  if (!detail) {
    return <div className="tev-page"><Alert type="error">Committee report not found.</Alert></div>;
  }

  const rd = detail.reportData || {};
  const pill = committeeStatusPill(detail.status);
  const isPending = detail.status === "PENDING";
  const assigned = detail.progress?.assigned || 0;
  const submitted = detail.progress?.submitted || 0;
  const pct = assigned > 0 ? Math.round((submitted / assigned) * 100) : 0;
  const changed = decision !== (detail.myDecision || "") || notes !== (detail.myNotes || "");

  return (
    <div className="tev-page">
      <button type="button" className="cmt-back" onClick={() => navigate(-1)}>
        <ArrowLeft size={14} /> Back
      </button>

      <div className="tev-hero">
        <div className="tev-hero-icon"><Landmark size={26} /></div>
        <div className="tev-hero-main">
          <h1>Committee Report — {detail.jobNumber}</h1>
          <p>{detail.procurementMethod || "—"} · generated {fmtDate(detail.generatedAt)}</p>
          <div className="tev-hero-tags">
            <span className={`tev-pill ${detail.committeeType === "MAJOR" ? "hero-purple" : "hero-blue"}`}>
              {detail.committeeType} Committee
            </span>
            <span className={`tev-pill hero-${pill.cls === "blue" ? "gray" : pill.cls}`}>{pill.label}</span>
            <span className="tev-pill"><Users size={11} /> {submitted} of {assigned} decided</span>
          </div>
        </div>
        <div className="tev-hero-actions">
          <button
            type="button"
            className="tev-btn tev-btn-ghost-light"
            onClick={handleDownload}
            disabled={downloading}
          >
            {downloading ? <Loader2 size={15} className="tev-spin" /> : <Download size={15} />}
            {detail.committeeType === "MAJOR" ? "Major committee report" : "Minor committee report"}
          </button>
        </div>
      </div>

      {error && <Alert type="error" onClose={() => setError("")}>{error}</Alert>}
      {info && <Alert type="success" onClose={() => setInfo("")}>{info}</Alert>}

      {detail.conflict && isPending && (
        <div className="tev-banner red">
          <AlertTriangle size={20} />
          <div className="tev-banner-body">
            <h3>The committee does not agree</h3>
            <p>
              Every member has decided, but the decisions are not the same. A report is only approved when all
              members choose the same thing. Read the members' notes below and revise your own decision if you agree with them.
            </p>
          </div>
        </div>
      )}

      {!isPending && (
        <div className={`tev-banner ${detail.status === "APPROVED" ? "green" : "amber"}`}>
          {detail.status === "APPROVED" ? <CheckCircle2 size={20} /> : <Send size={20} />}
          <div className="tev-banner-body">
            <h3>{pill.label} by the {detail.committeeType} Committee</h3>
            <p>
              {detail.status === "APPROVED"
                ? `Decided ${fmtDate(detail.decidedAt)}. The job has gone to ${detail.assignedAssistant || "the Supply Branch assistant"} to raise the Purchase Order.`
                : `Decided ${fmtDate(detail.decidedAt)}. The schedule has gone back to ${detail.assignedAssistant || "the Supply Branch assistant"} to update and send to the TEC Board again.`}
            </p>
            {detail.decisionNotes && <p style={{ marginTop: "0.5rem" }}><strong>Notes:</strong> {detail.decisionNotes}</p>}
          </div>
        </div>
      )}

      {/* ── TEC evaluation this report is based on ── */}
      <div className="tev-card">
        <div className="cmt-card-head-dark">
          <ShieldCheck size={18} />
          <div>
            <h2>Technical Evaluation Committee report</h2>
            <p>The technical evaluation this committee report was prepared from</p>
          </div>
        </div>
        <div className="tev-card-body cmt-tec-body">
          <div className="cmt-facts">
            {[
              ["TEC report reference", rd.tecReportRef || "—"],
              ["TEC decision", String(rd.status || "—").replace(/_/g, " ")],
              ["Finalized", fmtDate(rd.decidedAt)],
              ["Quotations called", `${rd.suppliersCalled ?? "—"} supplier(s)`],
              ["Quotations received", `${rd.suppliersResponded ?? "—"} supplier(s)`],
              ["Supply Branch officer", rd.requesterName || "—"],
            ].map(([label, value]) => (
              <div key={label}>
                <div className="cmt-fact-label">{label}</div>
                <div className="cmt-fact-value">{value}</div>
              </div>
            ))}
          </div>

          {rd.tecMembers?.length > 0 && (
            <div className="cmt-people">
              {rd.tecMembers.map((m, i) => (
                <span key={i} className="cmt-person">
                  <span className="cmt-person-name">{m.name}</span>
                  <span className="cmt-person-role">{m.designation || m.department || "TEC member"}</span>
                </span>
              ))}
            </div>
          )}

          {rd.decisionNotes && (
            <div className="cmt-member-notes" style={{ marginTop: "1rem" }}>
              <strong>TEC notes:</strong> {rd.decisionNotes}
            </div>
          )}
        </div>
      </div>

      {detail.jobItems?.length > 0 && <JobDocuments items={detail.jobItems} />}

      {/* ── Recommended suppliers ── */}
      {rd.recommendedSuppliers?.length > 0 && (
        <div className="tev-card">
          <div className="tev-card-head">
            <div>
              <h2 className="tev-card-title"><FileSpreadsheet size={18} /> Items recommended for purchase</h2>
              <p className="tev-card-sub">The supplier and price the committee is asked to approve for each item</p>
            </div>
          </div>
          <div className="tev-table-wrap">
            <table className="tev-table">
              <thead>
                <tr>
                  <th>Supplier</th>
                  <th>Item</th>
                  <th className="tev-num">Qty</th>
                  <th className="tev-num">Rate (Rs.)</th>
                  <th className="tev-num">Total</th>
                </tr>
              </thead>
              <tbody>
                {rd.recommendedSuppliers.map((s, i) => (
                  <tr key={i}>
                    <td><strong>{s.supplierName}</strong></td>
                    <td>{s.itemName}</td>
                    <td className="tev-num">{s.quantity}</td>
                    <td className="tev-num">{money(s.unitPrice)}</td>
                    <td className="tev-num"><strong>{money(s.totalPrice)}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="cmt-total">
            <span className="cmt-total-label">Total value of the job</span>
            <span className="cmt-total-value">{money(rd.totalAmountJob)}</span>
          </div>
        </div>
      )}

      {/* ── Per-supplier totals ── */}
      {rd.supplierTotals?.length > 1 && (
        <div className="tev-card">
          <div className="tev-card-head">
            <h2 className="tev-card-title">Value per supplier</h2>
          </div>
          <div className="tev-table-wrap">
            <table className="tev-table">
              <thead>
                <tr><th>Supplier</th><th className="tev-num">Total</th></tr>
              </thead>
              <tbody>
                {rd.supplierTotals.map((s, i) => (
                  <tr key={i}>
                    <td>{s.supplierName}</td>
                    <td className="tev-num"><strong>{money(s.total)}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── Rejected suppliers ── */}
      {rd.rejectedSuppliers?.length > 0 && (
        <div className="tev-card">
          <div className="tev-card-head">
            <div>
              <h2 className="tev-card-title"><XCircle size={18} /> Quotations not recommended</h2>
              <p className="tev-card-sub">Quotations the TEC Board did not recommend, with their reasons</p>
            </div>
          </div>
          <div className="tev-table-wrap">
            <table className="tev-table">
              <thead>
                <tr><th>Supplier</th><th>Item</th><th>Decision</th><th>Reason</th></tr>
              </thead>
              <tbody>
                {rd.rejectedSuppliers.map((s, i) => (
                  <tr key={i}>
                    <td>{s.supplierName}</td>
                    <td>{s.itemName}</td>
                    <td><span className="tev-pill red">{String(s.status || "").replace(/_/g, " ")}</span></td>
                    <td>{s.remarks || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── Committee panel ── */}
      <div className="tev-card">
        <div className="tev-card-head">
          <div>
            <h2 className="tev-card-title"><Users size={18} /> {detail.committeeType} Committee panel</h2>
            <p className="tev-card-sub">Every active member of this committee must decide, and all decisions must match</p>
          </div>
          <div className="tev-progress">
            <div className="tev-progress-bar">
              <span className={submitted >= assigned && assigned > 0 ? "full" : ""} style={{ width: `${pct}%` }} />
            </div>
            <div className="tev-progress-text">{submitted} of {assigned} decided</div>
          </div>
        </div>
        <div className="tev-card-body">
          {detail.panel?.length > 0 ? (
            <div className="cmt-panel">
              {detail.panel.map((m) => (
                <MemberCard key={m.userId} m={m} isMe={Number(m.userId) === Number(user?.id)} />
              ))}
            </div>
          ) : (
            <div className="tev-empty">
              <Users size={30} color="var(--s)" />
              <strong>No active members on this committee</strong>
              <span>Supply Branch registers committee members from the Supply Branch Dashboard.</span>
            </div>
          )}
        </div>
      </div>

      {/* ── Your decision ── */}
      {detail.canDecide && (
        <div className="tev-card">
          <div className="tev-card-head">
            <div>
              <h2 className="tev-card-title"><CheckCircle2 size={18} /> Your decision</h2>
              <p className="tev-card-sub">
                {detail.myDecision ? "You have already decided. You can revise it until the committee agrees." : "Choose one option"}
              </p>
            </div>
          </div>
          <div className="tev-card-body">
            <div className="cmt-decisions">
              {DECISIONS.map(({ value, label, Icon }) => (
                <button
                  key={value}
                  type="button"
                  className={`${value} ${decision === value ? "on" : ""}`}
                  onClick={() => setDecision(value)}
                  disabled={submitting}
                >
                  <Icon size={15} /> {label}
                </button>
              ))}
            </div>

            <p className="cmt-hint">
              <Info size={12} style={{ verticalAlign: "-2px" }} />{" "}
              A single rejection closes the report for the whole committee and sends the job back to the Supply Branch
              assistant. Every other decision waits for the rest of the members.
            </p>

            <div className="tev-remark">
              <label style={{ display: "block", fontSize: 11, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--s)", marginBottom: "0.4rem" }}>
                Notes {decision && decision !== "APPROVED" && <span style={{ color: "var(--r)" }}>*</span>}
              </label>
              <textarea
                className="tev-textarea"
                rows={4}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Explain your decision, or any condition attached to your approval…"
                disabled={submitting}
              />
            </div>

            <div style={{ marginTop: "1rem", display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
              <button
                type="button"
                className="tev-btn tev-btn-primary"
                onClick={handleSubmit}
                disabled={!decision || submitting || (!!detail.myDecision && !changed)}
              >
                {submitting ? <Loader2 size={15} className="tev-spin" /> : <Send size={15} />}
                {submitting ? "Saving…" : detail.myDecision ? "Revise my decision" : "Submit decision"}
              </button>
            </div>
          </div>
        </div>
      )}

      {!detail.canDecide && isPending && !detail.onPanel && (
        <div className="tev-banner blue">
          <Info size={20} />
          <div className="tev-banner-body">
            <h3>You are not on this committee</h3>
            <p>This report is for the {detail.committeeType} Procurement Committee, so you can read it but not decide on it.</p>
          </div>
        </div>
      )}
    </div>
  );
}
