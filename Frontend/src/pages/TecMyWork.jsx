import { useState, useEffect } from "react";
import { useNavigate, Link } from "react-router-dom";
import { LayoutDashboard, Inbox, AlertTriangle, Hourglass, History, Loader2, CheckCircle2 } from "lucide-react";
import Alert from "../components/Alert";
import { getMyTecQueue } from "../api/tecBoardEndpoints";
import { QueueRow } from "./Tecboarddashboard";
import "./TecEvaluation.css";

export default function TecMyWork({ user }) {
  const [queue, setQueue] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("action");
  const navigate = useNavigate();

  useEffect(() => {
    (async () => {
      try {
        const res = await getMyTecQueue();
        setQueue(Array.isArray(res.data) ? res.data : []);
      } catch (err) {
        setError(err.response?.data?.message || "Failed to load schedules");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const toStart = queue.filter((s) => s.myState !== "SUBMITTED");
  const conflicts = queue.filter((s) => s.myState === "SUBMITTED" && s.conflictCount > 0);
  const waiting = queue.filter((s) => s.myState === "SUBMITTED" && s.conflictCount === 0);

  const tabs = [
    { key: "action", label: "Needs your action", list: [...conflicts, ...toStart], Icon: Inbox },
    { key: "waiting", label: "Waiting on others", list: waiting, Icon: Hourglass },
  ];
  const current = tabs.find((t) => t.key === tab) || tabs[0];
  const open = (id) => navigate(`/tec-board?scheduleId=${id}`);
  const firstName = (user?.name || "").split(" ")[0];

  return (
    <div className="tev-page">
      <div className="tev-hero">
        <div className="tev-hero-icon"><LayoutDashboard size={26} /></div>
        <div className="tev-hero-main">
          <h1>Welcome{firstName ? `, ${firstName}` : ""}</h1>
          <p>Procurement schedules waiting for your technical evaluation</p>
        </div>
        <div className="tev-hero-actions">
          <Link to="/tec-history" className="tev-btn tev-btn-ghost-light" style={{ textDecoration: "none" }}>
            <History size={15} /> TEC History
          </Link>
        </div>
      </div>

      {error && <Alert type="error" onClose={() => setError("")}>{error}</Alert>}

      <div className="tev-stats">
        <button type="button" className={`tev-stat accent-amber ${tab === "action" ? "active" : ""}`} onClick={() => setTab("action")}>
          <div className="tev-stat-icon tone-amber"><Inbox size={20} /></div>
          <div><div className="tev-stat-value">{toStart.length}</div><div className="tev-stat-label">To evaluate</div></div>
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
            <CheckCircle2 size={34} color="var(--success-solid)" />
            <strong>{tab === "action" ? "Nothing needs your action" : "Nothing waiting on other members"}</strong>
            <span>Completed evaluations are in TEC History.</span>
          </div>
        ) : (
          <div className="tev-list">
            {current.list.map((s) => <QueueRow key={s.scheduleId} s={s} onOpen={open} />)}
          </div>
        )}
      </div>
    </div>
  );
}
