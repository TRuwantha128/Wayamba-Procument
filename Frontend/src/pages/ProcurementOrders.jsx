import { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import {
  Receipt, Search, Loader2, ChevronRight, Landmark, RefreshCcw,
  FileCheck2, Truck, Inbox, PackageCheck, CheckCircle2,
} from "lucide-react";
import api from "../api/client";
import Alert from "../components/Alert";
import "./TecEvaluation.css";
import "./Committee.css";

const money = (v) =>
  `Rs. ${Number(v || 0).toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const fmtDate = (v) =>
  v ? new Date(v).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "—";

const STAGES = {
  AWAITING_PO: { label: "Awaiting Purchase Order", cls: "amber" },
  DELIVERY: { label: "In delivery", cls: "blue" },
  VOUCHER: { label: "Voucher needed", cls: "purple" },
  COMPLETED: { label: "Completed", cls: "green" },
};

const FILTERS = [
  { key: "ALL", label: "All active" },
  { key: "AWAITING_PO", label: "Awaiting PO" },
  { key: "DELIVERY", label: "In delivery" },
  { key: "VOUCHER", label: "Voucher needed" },
  { key: "COMPLETED", label: "Completed" },
];

export default function ProcurementOrders() {
  const navigate = useNavigate();
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("ALL");
  const [search, setSearch] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const res = await api.get("/committee-reports/approved-for-po");
        setJobs(res.data.data || []);
      } catch (err) {
        setError(err.response?.data?.message || "Failed to load approved jobs");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const bucketOf = (job) =>
    job.stage || (job.status === "PO_GENERATED" ? "DELIVERY" : "AWAITING_PO");

  const visible = useMemo(
    () =>
      jobs.filter(
        (j) =>
          (filter === "ALL" ? bucketOf(j) !== "COMPLETED" : bucketOf(j) === filter) &&
          (!search || String(j.jobNumber).toLowerCase().includes(search.toLowerCase()))
      ),
    [jobs, filter, search]
  );

  const counts = useMemo(() => {
    const c = { ALL: 0, AWAITING_PO: 0, DELIVERY: 0, VOUCHER: 0, COMPLETED: 0 };
    jobs.forEach((j) => {
      const b = bucketOf(j);
      c[b] = (c[b] || 0) + 1;
      if (b !== "COMPLETED") c.ALL += 1;
    });
    return c;
  }, [jobs]);

  const pendingValue = useMemo(
    () =>
      jobs
        .filter((j) => bucketOf(j) === "AWAITING_PO")
        .reduce((sum, j) => sum + Number(j.reportData?.totalAmountJob || 0), 0),
    [jobs]
  );

  const committeeTag = (type) => {
    if (type === "REPEAT") return { label: "Repeat order", cls: "gray", Icon: RefreshCcw };
    if (type === "MAJOR") return { label: "Major Committee", cls: "purple", Icon: Landmark };
    return { label: "Minor Committee", cls: "blue", Icon: Landmark };
  };

  return (
    <div className="tev-page">
      <div className="tev-hero">
        <div className="tev-hero-icon"><Receipt size={26} /></div>
        <div className="tev-hero-main">
          <h1>Procurement Orders</h1>
          <p>Jobs the committee has approved — raise the Purchase Orders, follow the delivery and finish with the payment voucher</p>
        </div>
      </div>

      {error && <Alert type="error" onClose={() => setError("")}>{error}</Alert>}

      <div className="tev-stats">
        <button type="button" className={`tev-stat accent-amber ${filter === "AWAITING_PO" ? "active" : ""}`} onClick={() => setFilter("AWAITING_PO")}>
          <div className="tev-stat-icon tone-amber"><FileCheck2 size={20} /></div>
          <div><div className="tev-stat-value">{counts.AWAITING_PO}</div><div className="tev-stat-label">Awaiting Purchase Order</div></div>
        </button>
        <button type="button" className={`tev-stat accent-blue ${filter === "DELIVERY" ? "active" : ""}`} onClick={() => setFilter("DELIVERY")}>
          <div className="tev-stat-icon tone-blue"><Truck size={20} /></div>
          <div><div className="tev-stat-value">{counts.DELIVERY}</div><div className="tev-stat-label">In delivery</div></div>
        </button>
        <button type="button" className={`tev-stat accent-red ${filter === "VOUCHER" ? "active" : ""}`} onClick={() => setFilter("VOUCHER")}>
          <div className="tev-stat-icon tone-red"><Receipt size={20} /></div>
          <div><div className="tev-stat-value">{counts.VOUCHER}</div><div className="tev-stat-label">Voucher needed</div></div>
        </button>
        <button type="button" className={`tev-stat accent-green ${filter === "COMPLETED" ? "active" : ""}`} onClick={() => setFilter("COMPLETED")}>
          <div className="tev-stat-icon tone-green"><CheckCircle2 size={20} /></div>
          <div><div className="tev-stat-value">{counts.COMPLETED}</div><div className="tev-stat-label">Completed</div></div>
        </button>
      </div>

      {pendingValue > 0 && (
        <p className="cmt-hint" style={{ margin: 0 }}>
          <PackageCheck size={13} style={{ verticalAlign: "-2px" }} /> {money(pendingValue)} approved and not yet ordered.
        </p>
      )}

      <div className="tev-card">
        <div className="tev-card-head">
          <div className="tev-tabs">
            {FILTERS.map((f) => (
              <button key={f.key} type="button" className={`tev-tab ${filter === f.key ? "active" : ""}`} onClick={() => setFilter(f.key)}>
                {f.label} <span className="tev-tab-count">{counts[f.key]}</span>
              </button>
            ))}
          </div>
          <div style={{ position: "relative", minWidth: 220 }}>
            <Search size={15} style={{ position: "absolute", left: 10, top: 10, color: "var(--s)" }} />
            <input
              className="tev-input"
              style={{ paddingLeft: 32 }}
              placeholder="Search job number…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {loading ? (
          <div className="tev-loading"><Loader2 size={18} className="tev-spin" /> Loading…</div>
        ) : visible.length === 0 ? (
          <div className="tev-empty">
            <Inbox size={34} color="var(--s)" />
            <strong>{jobs.length === 0 ? "No approved jobs yet" : filter === "COMPLETED" ? "No completed jobs yet" : "No matches"}</strong>
            <span>
              {filter === "COMPLETED"
                ? "A job moves here once every order is received and paid by voucher."
                : "A job appears here once its procurement committee has approved it."}
            </span>
          </div>
        ) : (
          <div className="tev-list">
            {visible.map((job) => {
              const stage = bucketOf(job);
              const st = STAGES[stage] || { label: job.status, cls: "gray" };
              const tag = committeeTag(job.committeeType);
              const pending = stage === "AWAITING_PO";
              const go = () =>
                navigate(pending ? `/procurement-orders/${job.jobId}` : `/procurement-orders/${job.jobId}/delivery`);
              const action = {
                AWAITING_PO: { cls: "tev-btn-primary", Icon: Receipt, text: "Generate PO" },
                DELIVERY: { cls: "tev-btn-outline", Icon: Truck, text: "Delivery & documents" },
                VOUCHER: { cls: "tev-btn-primary", Icon: Receipt, text: "Create voucher" },
                COMPLETED: { cls: "tev-btn-outline", Icon: FileCheck2, text: "View record" },
              }[stage] || { cls: "tev-btn-outline", Icon: Truck, text: "Open" };

              return (
                <button
                  key={job.jobId}
                  type="button"
                  className={`tev-row ${pending || stage === "VOUCHER" ? "state-new" : "state-submitted"}`}
                  onClick={go}
                >
                  <div>
                    <div className="tev-row-title">
                      {(pending || stage === "VOUCHER") && <span className="tev-dot-new" />}
                      {job.jobNumber}
                      <span className={`tev-pill ${tag.cls}`}><tag.Icon size={11} /> {tag.label}</span>
                    </div>
                    <div className="tev-row-meta">
                      {job.procurementMethod === "RO" ? "Repeat order" : job.procurementMethod || "—"}
                      {job.decidedBy ? ` · approved by ${job.decidedBy}` : ""} · {fmtDate(job.decidedAt)}
                      {stage === "COMPLETED" && job.completedAt ? ` · completed ${fmtDate(job.completedAt)}` : ""}
                    </div>
                  </div>

                  <div className="tev-num" style={{ fontWeight: 800, color: "var(--ink)" }}>
                    {money(job.reportData?.totalAmountJob)}
                  </div>

                  <div>
                    <span className={`tev-pill ${st.cls}`}>{st.label}</span>
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                    <span className={`tev-btn ${action.cls} tev-btn-sm`}>
                      <action.Icon size={13} /> {action.text}
                    </span>
                    <ChevronRight size={16} color="var(--s)" />
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
