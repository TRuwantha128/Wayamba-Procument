import { useState, useEffect, useMemo } from "react";
import { useNavigate, Link } from "react-router-dom";
import {
  Landmark, Inbox, Hourglass, AlertTriangle, History, Loader2,
  CheckCircle2, ChevronRight, Users,
} from "lucide-react";
import Alert from "../components/Alert";
import { getCommitteePending } from "../api/committeeReportEndpoints";
import "./TecEvaluation.css";
import "./Committee.css";

const money = (v) =>
  `Rs. ${Number(v || 0).toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const fmtDate = (d) =>
  d ? new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "—";

const DECISION_LABEL = {
  APPROVED: "You approved",
  REJECTED: "You rejected",
  CLARIFICATION_REQUESTED: "You asked for clarification",
  RECOMMEND_AMENDMENT: "You recommended an amendment",
};

function ReportRow({ r, onOpen }) {
  const state = r.conflict ? "conflict" : r.myDecision ? "submitted" : "new";
  const assigned = r.progress?.assigned || 0;
  const submitted = r.progress?.submitted || 0;
  const pct = assigned > 0 ? Math.round((submitted / assigned) * 100) : 0;

  return (
    <button type="button" className={`tev-row state-${state}`} onClick={() => onOpen(r.approvalId)}>
      <div>
        <div className="tev-row-title">
          {!r.myDecision && <span className="tev-dot-new" />}
          {r.jobNumber}
          <span className={`tev-pill ${r.committeeType === "MAJOR" ? "purple" : "blue"}`}>
            {r.committeeType} Committee
          </span>
        </div>
        <div className="tev-row-meta">
          {r.procurementMethod || "—"} · {r.itemCount} item{r.itemCount !== 1 ? "s" : ""} · generated {fmtDate(r.generatedAt)}
        </div>
      </div>

      <div className="tev-num" style={{ fontWeight: 800, color: "var(--ink)" }}>
        {money(r.totalAmountJob)}
      </div>

      <div className="tev-progress">
        <div className="tev-progress-bar">
          <span className={submitted >= assigned && assigned > 0 ? "full" : ""} style={{ width: `${pct}%` }} />
        </div>
        <div className="tev-progress-text">
          {submitted} of {assigned} member{assigned !== 1 ? "s" : ""} decided
        </div>
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
        {r.conflict ? (
          <span className="tev-pill red"><AlertTriangle size={11} /> Decisions differ</span>
        ) : r.myDecision ? (
          <span className="tev-pill green"><CheckCircle2 size={11} /> {DECISION_LABEL[r.myDecision]}</span>
        ) : (
          <span className="tev-pill amber">Needs your decision</span>
        )}
        <ChevronRight size={16} color="var(--s)" />
      </div>
    </button>
  );
}

export default function CommitteeMyWork({ user }) {
  const navigate = useNavigate();
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("action");

  useEffect(() => {
    (async () => {
      try {
        const res = await getCommitteePending();
        const data = res.data.data || res.data;
        setReports(Array.isArray(data) ? data : []);
      } catch (err) {
        setError(err.response?.data?.message || "Failed to load committee reports");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const committeeType = reports[0]?.committeeType
    || (String(user?.role || "").toUpperCase().includes("MAJOR") ? "MAJOR" : "MINOR");

  const toDecide = useMemo(() => reports.filter((r) => !r.myDecision), [reports]);
  const conflicts = useMemo(() => reports.filter((r) => r.myDecision && r.conflict), [reports]);
  const waiting = useMemo(() => reports.filter((r) => r.myDecision && !r.conflict), [reports]);

  const tabs = [
    { key: "action", label: "Needs your decision", list: [...conflicts, ...toDecide], Icon: Inbox },
    { key: "waiting", label: "Waiting on others", list: waiting, Icon: Hourglass },
  ];
  const current = tabs.find((t) => t.key === tab) || tabs[0];
  const open = (approvalId) => navigate(`/committee-approval/${approvalId}`);
  const firstName = (user?.name || "").split(" ")[0];

  return (
    <div className="tev-page">
      <div className="tev-hero">
        <div className="tev-hero-icon"><Landmark size={26} /></div>
        <div className="tev-hero-main">
          <h1>Welcome{firstName ? `, ${firstName}` : ""}</h1>
          <p>Committee reports waiting for the {committeeType} Procurement Committee</p>
          <div className="tev-hero-tags">
            <span className="tev-pill"><Users size={11} /> Every member must agree before a report is approved</span>
          </div>
        </div>
        <div className="tev-hero-actions">
          <Link to="/committee-history" className="tev-btn tev-btn-ghost-light" style={{ textDecoration: "none" }}>
            <History size={15} /> Committee History
          </Link>
        </div>
      </div>

      {error && <Alert type="error" onClose={() => setError("")}>{error}</Alert>}

      <div className="tev-stats">
        <button type="button" className={`tev-stat accent-amber ${tab === "action" ? "active" : ""}`} onClick={() => setTab("action")}>
          <div className="tev-stat-icon tone-amber"><Inbox size={20} /></div>
          <div><div className="tev-stat-value">{toDecide.length}</div><div className="tev-stat-label">To decide</div></div>
        </button>
        <button type="button" className={`tev-stat accent-red ${tab === "action" ? "active" : ""}`} onClick={() => setTab("action")}>
          <div className="tev-stat-icon tone-red"><AlertTriangle size={20} /></div>
          <div><div className="tev-stat-value">{conflicts.length}</div><div className="tev-stat-label">Decisions differ</div></div>
        </button>
        <button type="button" className={`tev-stat accent-blue ${tab === "waiting" ? "active" : ""}`} onClick={() => setTab("waiting")}>
          <div className="tev-stat-icon tone-blue"><Hourglass size={20} /></div>
          <div><div className="tev-stat-value">{waiting.length}</div><div className="tev-stat-label">Waiting on others</div></div>
        </button>
      </div>

      <div className="tev-card">
        <div className="tev-card-head">
          <div className="tev-tabs">
            {tabs.map(({ key, label, list, Icon }) => (
              <button key={key} type="button" className={`tev-tab ${tab === key ? "active" : ""}`} onClick={() => setTab(key)}>
                <Icon size={14} /> {label} <span className="tev-tab-count">{list.length}</span>
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="tev-loading"><Loader2 size={18} className="tev-spin" /> Loading…</div>
        ) : current.list.length === 0 ? (
          <div className="tev-empty">
            <CheckCircle2 size={34} color="var(--g)" />
            <strong>{tab === "action" ? "Nothing needs your decision" : "Nothing waiting on other members"}</strong>
            <span>Reports the committee has finished are in Committee History.</span>
          </div>
        ) : (
          <div className="tev-list">
            {current.list.map((r) => <ReportRow key={r.approvalId} r={r} onOpen={open} />)}
          </div>
        )}
      </div>
    </div>
  );
}
