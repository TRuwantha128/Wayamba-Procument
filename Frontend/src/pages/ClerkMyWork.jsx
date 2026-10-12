import { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import {
  Briefcase,
  PlayCircle,
  Hourglass,
  ShieldCheck,
  Send,
  AlertTriangle,
  ChevronRight,
  CalendarClock,
  CheckCircle2,
  Inbox,
  ClipboardList,
  Landmark,
  Receipt,
} from "lucide-react";
import api from "../api/client";
import Alert from "../components/Alert";
import UrgentQueue from "../components/UrgentQueue";
import { getQuotationSchedule } from "../api/quotationEndpoints";
import { getTecSchedule } from "../api/tecBoardEndpoints";
import {
  departmentLabel,
  formatDisplayDate,
  dayValue,
  isProcurementStage,
} from "../utils/clerkJobs";
import "./ClerkMyWork.css";

const DAY = 24 * 60 * 60 * 1000;

const greeting = () => {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
};

const daysUntil = (deadline) => {
  const d = dayValue(deadline);
  if (!d) return null;
  return Math.round((d - dayValue(new Date())) / DAY);
};

const countdownLabel = (days) => {
  if (days === null) return { text: "No deadline", tone: "neutral" };
  if (days < 0) return { text: `Closed ${Math.abs(days)} day${Math.abs(days) !== 1 ? "s" : ""} ago`, tone: "danger" };
  if (days === 0) return { text: "Closes today", tone: "warning" };
  if (days === 1) return { text: "Closes tomorrow", tone: "warning" };
  if (days <= 3) return { text: `${days} days left`, tone: "warning" };
  return { text: `${days} days left`, tone: "info" };
};

const analyseJob = (job, schedule, tec) => {
  const suppliers = schedule?.suppliers || [];
  const deadlines = suppliers.map((s) => s.submission_deadline).filter(Boolean);
  const deadline = deadlines.length
    ? deadlines.reduce((a, b) => (dayValue(a) >= dayValue(b) ? a : b))
    : null;
  const days = daysUntil(deadline);
  const invited = suppliers.length;
  const received = suppliers.filter((s) => s.quotation_received).length;
  const missingPrices = suppliers.filter((s) => s.quotation_received && !(parseFloat(s.quoted_price) > 0)).length;
  const closed = days !== null && days < 0;
  const allResponded = invited > 0 && received === invited;
  const tecStatus = tec?.status || null;
  const committee = tec?.committee || null;
  const committeeStatus = committee?.status || null;
  const committeeReturned =
    committeeStatus && !["PENDING", "APPROVED"].includes(committeeStatus);

  let stage = "new";
  let task = null;

  if (job.status === "CLERK_ASSIGNED" || job.status === "METHOD_SELECTED") {
    stage = "new";
    task = { priority: 2, tone: "info", title: "Start this job", detail: "Choose the supplier category to begin sourcing.", cta: "Start" };
  } else if (job.status === "CATEGORY_SELECTED") {
    stage = "new";
    task = { priority: 2, tone: "info", title: "Invite suppliers", detail: "Select suppliers and send the quotation letters.", cta: "Continue" };
  } else if (job.status === "COMMITTEE_APPROVED_PENDING_PO") {
    stage = "po";
    task = {
      priority: 0,
      tone: "success",
      title: `${committee?.type || "The"} Committee approved this job`,
      detail: "Raise the Purchase Orders so the suppliers can be ordered from and delivery can start.",
      cta: "Generate PO",
      route: `/procurement-orders/${job.id}`,
    };
  } else if (committeeReturned) {
    stage = "tec";
    const what =
      committeeStatus === "REJECTED"
        ? "rejected the report"
        : committeeStatus === "CLARIFICATION_REQUESTED"
        ? "asked for clarification"
        : "recommended an amendment";
    task = {
      priority: 0,
      tone: "danger",
      title: `${committee.type || ""} Committee ${what}`.trim(),
      detail: tec?.notes || "Read the committee's notes, update the schedule and send it to the TEC Board again.",
      cta: "Update & resubmit",
      focus: "schedule",
    };
  } else if (tecStatus === "RETURNED") {
    stage = "tec";
    const acts = tec?.outcome?.actions || [];
    task = {
      priority: 0,
      tone: "danger",
      title: "TEC Board returned the schedule",
      detail: acts.length
        ? `${acts.map((a) => `${a.decision === "RECALL" ? "Recall" : "Call sample"}: ${a.supplierName} (${a.itemName})`).join("; ")}. Update the schedule and resubmit.`
        : "Update the schedule as requested by the TEC Board and resubmit.",
      cta: "Update & resubmit",
      focus: "schedule",
    };
  } else if (tecStatus === "CLARIFICATION_REQUESTED") {
    stage = "tec";
    task = { priority: 0, tone: "danger", title: "TEC Board asked for clarification", detail: tec?.notes || "Review the TEC Board notes and respond.", cta: "Review" };
  } else if (tecStatus === "REJECTED") {
    stage = "tec";
    task = { priority: 0, tone: "danger", title: "TEC Board rejected the schedule", detail: tec?.notes || "Check the decision and agree next steps with Supply Branch.", cta: "Review" };
  } else if (committeeStatus === "PENDING") {
    stage = "committee";
  } else if (tecStatus === "APPROVED" || job.status === "QUOTATION_EVALUATED") {
    stage = "done";
  } else if (tecStatus === "PENDING") {
    stage = "tec";
  } else if (isProcurementStage(job.status)) {
    stage = "quotes";
    if (missingPrices > 0) {
      task = {
        priority: closed || allResponded ? 1 : 2,
        tone: "warning",
        title: `Enter prices for ${missingPrices} quotation${missingPrices !== 1 ? "s" : ""}`,
        detail: "Quotations are marked received but have no prices yet.",
        cta: "Enter prices",
        focus: "schedule",
      };
    } else if ((closed || allResponded) && received === 0) {
      task = { priority: 1, tone: "danger", title: "No quotations received", detail: "The deadline has passed with no responses. Discuss re-calling quotations with Supply Branch.", cta: "Open" };
    } else if (closed || allResponded) {
      task = {
        priority: 1,
        tone: "success",
        title: "Ready to send to TEC Board",
        detail: `${received} of ${invited} quotation${invited !== 1 ? "s" : ""} received. Review the schedule and send it for evaluation.`,
        cta: "Review & send",
        focus: "schedule",
      };
    }
  }

  return { job, schedule, tec, deadline, days, invited, received, missingPrices, stage, task, tecStatus, committeeStatus };
};

export default function ClerkMyWork({ user }) {
  const navigate = useNavigate();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tecTab, setTecTab] = useState("pending");

  useEffect(() => {
    load();
  }, []);

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await api.get("/procurement/jobs/assigned");
      const data = res.data.data || res.data;
      const jobs = Array.isArray(data) ? data : [];
      const analysed = await Promise.all(
        jobs.map(async (job) => {
          const needsTec =
            isProcurementStage(job.status) || job.status === "COMMITTEE_APPROVED_PENDING_PO";
          if (!needsTec) return analyseJob(job, null, null);
          const [schRes, tecRes] = await Promise.allSettled([
            getQuotationSchedule(job.id),
            getTecSchedule(job.id),
          ]);
          const schedule = schRes.status === "fulfilled" ? schRes.value.data : null;
          let tec = null;
          if (tecRes.status === "fulfilled") {
            const t = tecRes.value.data?.data || tecRes.value.data;
            if (t && t.id && t.status) tec = t;
          }
          return analyseJob(job, schedule, tec);
        })
      );
      setRows(analysed);
    } catch {
      setError("Failed to load your work");
    } finally {
      setLoading(false);
    }
  };

  const openJob = (row) =>
    row.task?.route
      ? navigate(row.task.route)
      : navigate(`/clerk-jobs/${row.job.id}`, { state: { job: row.job } });

  const stats = useMemo(() => ({
    active: rows.length,
    toStart: rows.filter((r) => r.stage === "new").length,
    awaiting: rows.filter((r) => r.stage === "quotes").length,
    ready: rows.filter((r) => r.task && r.task.title === "Ready to send to TEC Board").length,
    tec: rows.filter((r) => r.tecStatus === "PENDING").length,
    committee: rows.filter((r) => r.stage === "committee").length,
    po: rows.filter((r) => r.stage === "po").length,
  }), [rows]);

  const tasks = rows
    .filter((r) => r.task)
    .sort((a, b) => a.task.priority - b.task.priority || (a.days ?? 999) - (b.days ?? 999));

  const deadlines = rows
    .filter((r) => r.stage === "quotes" && r.deadline)
    .sort((a, b) => dayValue(a.deadline) - dayValue(b.deadline));

  const tecPending = rows
    .filter((r) => r.tecStatus === "PENDING")
    .sort((a, b) => new Date(a.tec?.sentAt || 0) - new Date(b.tec?.sentAt || 0));
  const tecDecided = rows
    .filter((r) => r.stage === "done")
    .sort((a, b) => new Date(b.tec?.decidedAt || 0) - new Date(a.tec?.decidedAt || 0));

  const committeePending = rows.filter((r) => r.stage === "committee");
  const committeeReady = rows.filter((r) => r.stage === "po");

  const daysSince = (value) => {
    const d = dayValue(value);
    if (!d) return null;
    return Math.max(0, Math.round((dayValue(new Date()) - d) / DAY));
  };

  const votesOf = (tec) => {
    const decided = (tec?.memberDecisions || []).filter((d) => d.decision).length;
    const total = tec?.activeMemberCount || 0;
    return { decided, total };
  };

  const itemsText = (job) => {
    const names = (job.items || []).map((i) => i.item_name);
    if (names.length <= 2) return names.join(", ") || "No items";
    return `${names.slice(0, 2).join(", ")} +${names.length - 2} more`;
  };

  const firstName = (user?.name || "").split(" ")[0];
  const today = new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

  const kpis = [
    { key: "active", label: "Active jobs", value: stats.active, Icon: Briefcase, tone: "navy" },
    { key: "toStart", label: "To start", value: stats.toStart, Icon: PlayCircle, tone: "info" },
    { key: "awaiting", label: "Awaiting quotations", value: stats.awaiting, Icon: Hourglass, tone: "warning" },
    { key: "ready", label: "Ready for TEC", value: stats.ready, Icon: Send, tone: "success" },
    { key: "tec", label: "Awaiting TEC decision", value: stats.tec, Icon: ShieldCheck, tone: "attention" },
    { key: "committee", label: "Awaiting committee", value: stats.committee, Icon: Landmark, tone: "attention" },
    { key: "po", label: "Ready for PO", value: stats.po, Icon: Receipt, tone: "success" },
  ];

  if (loading) {
    return (
      <div className="mw-page">
        <div className="loading-state">Loading your work...</div>
      </div>
    );
  }

  return (
    <div className="mw-page">
      <header className="mw-hero">
        <div>
          <p className="mw-date">{today}</p>
          <h1 className="mw-title">{greeting()}{firstName ? `, ${firstName}` : ""}</h1>
          <p className="mw-sub">
            {tasks.length > 0
              ? `You have ${tasks.length} job${tasks.length !== 1 ? "s" : ""} that need${tasks.length === 1 ? "s" : ""} your action.`
              : "You're all caught up. Nothing needs your action right now."}
          </p>
        </div>
        <button type="button" className="mw-hero-btn" onClick={() => navigate("/clerk-jobs")}>
          <ClipboardList size={16} /> All Delivery Jobs
        </button>
      </header>

      {error && <Alert type="error">{error}</Alert>}

      <UrgentQueue assignedOnly />

      <div className="mw-kpis">
        {kpis.map(({ key, label, value, Icon, tone }) => (
          <div key={key} className={`mw-kpi mw-kpi-${tone}`}>
            <span className="mw-kpi-icon"><Icon size={20} /></span>
            <div>
              <div className="mw-kpi-value">{value}</div>
              <div className="mw-kpi-label">{label}</div>
            </div>
          </div>
        ))}
      </div>

      <div className="mw-grid">
        <section className="mw-panel mw-panel-main">
          <header className="mw-panel-head">
            <h2>Action required</h2>
            <span className="mw-count">{tasks.length}</span>
          </header>
          {tasks.length === 0 ? (
            <div className="mw-empty">
              <CheckCircle2 size={32} />
              <strong>All caught up</strong>
              <span>New jobs and follow-ups will appear here.</span>
            </div>
          ) : (
            <ul className="mw-tasks">
              {tasks.map((r) => (
                <li key={r.job.id} className={`mw-task mw-tone-${r.task.tone}`} onClick={() => openJob(r)}>
                  <span className="mw-task-bar" />
                  <div className="mw-task-body">
                    <div className="mw-task-top">
                      <span className="mw-task-title">
                        {r.task.priority === 0 && <AlertTriangle size={15} />}
                        {r.task.title}
                      </span>
                      <span className="mw-task-job">{r.job.job_number}</span>
                    </div>
                    <div className="mw-task-detail">{r.task.detail}</div>
                    <div className="mw-task-meta">
                      <span className="mw-chip">{r.job.procurement_method || "—"}</span>
                      <span>{itemsText(r.job)}</span>
                      <span className="mw-dot">•</span>
                      <span>{departmentLabel(r.job)}</span>
                      {r.deadline && (
                        <>
                          <span className="mw-dot">•</span>
                          <span>Deadline {formatDisplayDate(r.deadline)}</span>
                        </>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="mw-task-cta"
                    onClick={(e) => {
                      e.stopPropagation();
                      openJob(r);
                    }}
                  >
                    {r.task.cta} <ChevronRight size={15} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="mw-side">
          <section className="mw-panel">
            <header className="mw-panel-head">
              <h2><CalendarClock size={17} /> Quotation deadlines</h2>
              <span className="mw-count">{deadlines.length}</span>
            </header>
            {deadlines.length === 0 ? (
              <div className="mw-empty mw-empty-sm">
                <Inbox size={24} />
                <span>No jobs waiting for quotations.</span>
              </div>
            ) : (
              <ul className="mw-deadlines">
                {deadlines.map((r) => {
                  const cd = countdownLabel(r.days);
                  const pct = r.invited ? Math.round((r.received / r.invited) * 100) : 0;
                  return (
                    <li key={r.job.id} onClick={() => openJob(r)}>
                      <div className="mw-dl-top">
                        <strong>{r.job.job_number}</strong>
                        <span className={`mw-pill mw-pill-${cd.tone}`}>{cd.text}</span>
                      </div>
                      <div className="mw-dl-items">{itemsText(r.job)}</div>
                      <div className="mw-progress">
                        <span style={{ width: `${pct}%` }} />
                      </div>
                      <div className="mw-dl-foot">
                        <span>{r.received} of {r.invited} quotations received</span>
                        <span>{formatDisplayDate(r.deadline)}</span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="mw-panel">
            <header className="mw-panel-head">
              <h2><ShieldCheck size={17} /> TEC Board</h2>
            </header>
            <div className="mw-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={tecTab === "pending"}
                className={`mw-tab ${tecTab === "pending" ? "active" : ""}`}
                onClick={() => setTecTab("pending")}
              >
                Awaiting decision <span className="mw-count">{tecPending.length}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tecTab === "decided"}
                className={`mw-tab ${tecTab === "decided" ? "active" : ""}`}
                onClick={() => setTecTab("decided")}
              >
                Approved <span className="mw-count">{tecDecided.length}</span>
              </button>
            </div>

            {tecTab === "pending" && (
              tecPending.length === 0 ? (
                <div className="mw-empty mw-empty-sm">
                  <Inbox size={24} />
                  <span>No schedules waiting for a TEC decision.</span>
                </div>
              ) : (
                <ul className="mw-tec">
                  {tecPending.map((r) => {
                    const waited = daysSince(r.tec?.sentAt);
                    const { decided, total } = votesOf(r.tec);
                    const pct = total ? Math.round((decided / total) * 100) : 0;
                    return (
                      <li key={r.job.id} onClick={() => openJob(r)}>
                        <div className="mw-tec-top">
                          <strong>{r.job.job_number}</strong>
                          <span className={`mw-pill mw-pill-${waited !== null && waited >= 7 ? "danger" : "warning"}`}>
                            {waited === null ? "Waiting" : waited === 0 ? "Sent today" : `Waiting ${waited} day${waited !== 1 ? "s" : ""}`}
                          </span>
                        </div>
                        <div className="mw-dl-items">{itemsText(r.job)}</div>
                        {total > 0 && (
                          <>
                            <div className="mw-progress mw-progress-attention">
                              <span style={{ width: `${pct}%` }} />
                            </div>
                            <div className="mw-dl-foot">
                              <span>{decided} of {total} members responded</span>
                              <span>Sent {formatDisplayDate(r.tec?.sentAt)}</span>
                            </div>
                          </>
                        )}
                        {total === 0 && (
                          <div className="mw-dl-foot">
                            <span>Sent {formatDisplayDate(r.tec?.sentAt)}</span>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )
            )}

            {tecTab === "decided" && (
              tecDecided.length === 0 ? (
                <div className="mw-empty mw-empty-sm">
                  <Inbox size={24} />
                  <span>No approved schedules yet.</span>
                </div>
              ) : (
                <ul className="mw-tec">
                  {tecDecided.map((r) => (
                    <li key={r.job.id} onClick={() => openJob(r)}>
                      <div className="mw-tec-top">
                        <strong>{r.job.job_number}</strong>
                        <span className="mw-pill mw-pill-success">
                          <CheckCircle2 size={11} /> Approved
                        </span>
                      </div>
                      <div className="mw-dl-items">{itemsText(r.job)}</div>
                      <div className="mw-dl-foot">
                        <span>Next: Committee approval and purchase order</span>
                        {r.tec?.decidedAt && <span>{formatDisplayDate(r.tec.decidedAt)}</span>}
                      </div>
                    </li>
                  ))}
                </ul>
              )
            )}
          </section>

          <section className="mw-panel">
            <header className="mw-panel-head">
              <h2><Landmark size={17} /> Procurement Committee</h2>
              <span className="mw-count">{committeePending.length + committeeReady.length}</span>
            </header>
            {committeePending.length === 0 && committeeReady.length === 0 ? (
              <div className="mw-empty mw-empty-sm">
                <Inbox size={24} />
                <span>No jobs with the committee right now.</span>
              </div>
            ) : (
              <ul className="mw-tec">
                {committeeReady.map((r) => (
                  <li key={r.job.id} onClick={() => navigate(`/procurement-orders/${r.job.id}`)}>
                    <div className="mw-tec-top">
                      <strong>{r.job.job_number}</strong>
                      <span className="mw-pill mw-pill-success">
                        <CheckCircle2 size={11} /> Approved
                      </span>
                    </div>
                    <div className="mw-dl-items">{itemsText(r.job)}</div>
                    <div className="mw-dl-foot">
                      <span>Next: raise the Purchase Order</span>
                      <span>{r.tec?.committee?.type ? `${r.tec.committee.type} Committee` : ""}</span>
                    </div>
                  </li>
                ))}
                {committeePending.map((r) => {
                  const waited = daysSince(r.tec?.committee?.generatedAt);
                  return (
                    <li key={r.job.id} onClick={() => openJob(r)}>
                      <div className="mw-tec-top">
                        <strong>{r.job.job_number}</strong>
                        <span className={`mw-pill mw-pill-${waited !== null && waited >= 7 ? "danger" : "warning"}`}>
                          {waited === null ? "With committee" : waited === 0 ? "Sent today" : `Waiting ${waited} day${waited !== 1 ? "s" : ""}`}
                        </span>
                      </div>
                      <div className="mw-dl-items">{itemsText(r.job)}</div>
                      <div className="mw-dl-foot">
                        <span>{r.tec?.committee?.type ? `${r.tec.committee.type} Committee reviewing` : "Awaiting committee decision"}</span>
                        <span>{formatDisplayDate(r.tec?.committee?.generatedAt)}</span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
