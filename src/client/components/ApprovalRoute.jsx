import { useState } from "react";
import { Check, Clock, X, HelpCircle, Undo2, Circle, Route, Truck, ChevronDown, ChevronUp } from "lucide-react";
import Card from "./Card";
import { groupApprovalRoute } from "../utils/approvalRoute";
import "./ApprovalRoute.css";

const STATE_META = {
  APPROVED:                { label: "Approved",                icon: Check,      cls: "is-approved" },
  DONE:                    { label: "Done",                    icon: Check,      cls: "is-approved" },
  REJECTED:                { label: "Rejected",                icon: X,          cls: "is-rejected" },
  CLARIFICATION_REQUESTED: { label: "Clarification requested", icon: HelpCircle, cls: "is-clarify" },
  RETURNED:                { label: "Returned to requester",   icon: Undo2,      cls: "is-clarify" },
  CURRENT:                 { label: "In progress",             icon: Clock,      cls: "is-current" },
  WAITING:                 { label: "Up next",                 icon: Circle,     cls: "is-waiting" },
  NOT_REACHED:             { label: "Not reached",             icon: Circle,     cls: "is-skipped" },
};

const fmtDate = (d) =>
  d
    ? new Date(d).toLocaleString("en-GB", {
        day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
      })
    : null;

function Step({ state, title, sub, date, note, isLast, currentLabel }) {
  const meta = STATE_META[state] || STATE_META.WAITING;
  const Icon = meta.icon;
  return (
    <li className={`ar-step ${meta.cls}`}>
      <div className="ar-rail">
        <span className="ar-node"><Icon size={14} strokeWidth={2.75} /></span>
        {!isLast && <span className="ar-line" />}
      </div>
      <div className="ar-body">
        <div className="ar-head">
          <div>
            <div className="ar-role">{title}</div>
            {sub && <div className="ar-sub">{sub}</div>}
          </div>
          <span className="ar-pill">{state === "CURRENT" && currentLabel ? currentLabel : meta.label}</span>
        </div>
        {date && <div className="ar-when">{fmtDate(date)}</div>}
        {note && <div className="ar-note">{note}</div>}
      </div>
    </li>
  );
}

export default function ApprovalRoute({ request }) {
  const [expanded, setExpanded] = useState(false);
  const groups = groupApprovalRoute(request?.approval_route || [], request?.status);
  const proc = request?.procurement_route;
  const procStages = proc?.stages || [];
  if (groups.length === 0 && procStages.length === 0) return null;

  const total = groups.length + procStages.length;
  const done =
    groups.filter((g) => g.state === "APPROVED").length +
    procStages.filter((s) => s.state === "DONE").length;
  const pct = total ? Math.round((done / total) * 100) : 0;

  const flat = [
    ...groups.map((g) => ({
      key: `a-${g.key}`,
      state: g.state,
      title: g.label,
      sub: g.names.length ? `${g.stage === "SPEC_REVIEW" ? "Specification review" : "Approval"} · ${g.names.join(", ")}` : null,
      note: g.actor?.comments,
      date: g.actor?.decided_at,
      currentLabel: "In review now",
    })),
    ...procStages.map((s) => ({
      key: `p-${s.key}`,
      state: s.state,
      title: s.label,
      sub: s.detail,
      date: s.date,
      currentLabel: s.owner === "REQUESTER" ? "Requester action" : null,
    })),
  ];
  const stopIdx = flat.findIndex((f) => ["REJECTED", "CLARIFICATION_REQUESTED", "RETURNED"].includes(f.state));
  const curIdx = flat.findIndex((f) => f.state === "CURRENT");
  const focusIdx = stopIdx !== -1 ? stopIdx : curIdx;
  const focus = focusIdx !== -1 ? [flat[focusIdx], ...flat.slice(focusIdx + 1).filter((f) => f.state === "WAITING").slice(0, 1)] : [];
  const allDone = done === total;

  const openEnded =
    request.status === "APPROVAL_PENDING" &&
    !(request.approval_route || []).some((s) => s.order > 1);

  return (
    <Card className="approval-route-card">
      <div className="section-header">
        <Route size={16} />
        <h2>Request Journey</h2>
        <span className="ar-progress">{done} of {total} complete</span>
      </div>
      <div className="section-body-padded">
        <div className="ar-bar" aria-hidden="true"><span style={{ width: `${pct}%` }} /></div>

        {!expanded && (
          <div className="ar-summary">
            {focus.length > 0 ? (
              <ol className="ar-list">
                {focus.map((f, i) => (
                  <Step key={f.key} {...f} isLast={i === focus.length - 1} />
                ))}
              </ol>
            ) : (
              <p className="ar-phase-note">
                {allDone ? "Every step of this request is complete." : "Waiting for the next step to start."}
              </p>
            )}
          </div>
        )}

        <button type="button" className="ar-toggle" onClick={() => setExpanded((v) => !v)} aria-expanded={expanded}>
          {expanded ? <>Hide full journey <ChevronUp size={16} /></> : <>View full journey ({total} steps) <ChevronDown size={16} /></>}
        </button>

        {expanded && groups.length > 0 && (
          <section className="ar-phase">
            <div className="ar-phase-head">
              <span className="ar-phase-title">Approvals</span>
            </div>
            <ol className="ar-list">
              {groups.map((g, idx) => (
                <Step
                  key={g.key}
                  state={g.state}
                  currentLabel="In review now"
                  title={g.label}
                  sub={
                    <>
                      {g.stage === "SPEC_REVIEW"
                        ? `Specification review${g.item_type ? ` · ${g.item_type.replace(/_/g, " ")}` : ""}`
                        : "Approval"}
                      {g.names.length > 0 && <> · {g.names.join(", ")}</>}
                    </>
                  }
                  date={g.actor?.decided_at}
                  note={g.actor?.comments}
                  isLast={idx === groups.length - 1}
                />
              ))}
            </ol>
            {openEnded && (
              <p className="ar-footnote">
                Further approvers are added after this stage, based on the approval level the request needs.
              </p>
            )}
          </section>
        )}

        {expanded && procStages.length > 0 && (
          <section className={`ar-phase${proc.track === "URGENT_SQ" ? " is-urgent-track" : ""}`}>
            <div className="ar-phase-head">
              <span className="ar-phase-title">
                <Truck size={15} /> Procurement
              </span>
              <span className="ar-track">{proc.track_label}</span>
            </div>
            {!proc.started && (
              <p className="ar-phase-note">These steps begin once all approvals are complete.</p>
            )}
            <ol className="ar-list">
              {procStages.map((s, idx) => (
                <Step
                  key={s.key}
                  state={s.state}
                  currentLabel={s.owner === "REQUESTER" ? "Requester action" : null}
                  title={s.label}
                  sub={s.detail}
                  date={s.date}
                  isLast={idx === procStages.length - 1}
                />
              ))}
            </ol>
          </section>
        )}
      </div>
    </Card>
  );
}
