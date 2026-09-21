import { useEffect, useMemo, useState } from "react";
import { Wallet, History, Info } from "lucide-react";
import { YearMenu, ReportButtons } from "../components/BudgetTree";
import { budgetEndpoints, formatRs } from "../api/budgetEndpoints";
import { BudgetTree, BudgetDetailsModal } from "../components/BudgetTree";
import "./Budgets.css";

const fmtDate = (d) => (d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "");

export default function MyBudget() {
  const [data, setData] = useState(null);
  const [yearId, setYearId] = useState(null);
  const [source, setSource] = useState(null);
  const [details, setDetails] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    setError("");
    budgetEndpoints
      .mine(yearId)
      .then((r) => setData(r.data))
      .catch((err) => setError(err.response?.data?.message || "Could not load your budget."));
  }, [yearId]);

  const sources = useMemo(() => {
    const present = new Set((data?.budgets || []).map((b) => b.funding_source));
    return (data?.funding_sources || []).filter((f) => present.has(f.key));
  }, [data]);

  useEffect(() => {
    if (sources.length && !sources.some((s) => s.key === source)) setSource(sources[0].key);
  }, [sources, source]);

  const budgets = (data?.budgets || []).filter((b) => b.funding_source === source);
  const ids = new Set(budgets.map((b) => b.id));
  const tops = budgets.filter((b) => !b.parent_budget_id || !ids.has(b.parent_budget_id));
  const mine = tops[0];

  return (
    <div className="bg-page">
      <div className="bg-hero">
        <div className="bg-hero-left">
          <div className="bg-hero-icon"><Wallet size={24} /></div>
          <div>
            <h1>My Budget</h1>
            <p>How much you have, what is reserved, and what has been spent — including the accounts under you.</p>
          </div>
        </div>
        {data?.years?.length > 0 && (
          <div className="bg-hero-right">
            <YearMenu years={data.years} value={yearId || data.year?.id} onChange={setYearId} />
          </div>
        )}
      </div>

      {error && <div className="bg-alert">{error}</div>}

      {data && !data.year && (
        <div className="bg-card bg-empty-card">
          <Info size={22} />
          <h3>No budget assigned</h3>
          <p>Supply Branch has not given you or your account a budget yet.</p>
        </div>
      )}

      {data?.year && (
        <>
          <div className="bg-yearbar">
            <History size={16} />
            <span>
              <strong>{data.year.label}</strong> · {fmtDate(data.year.starts_on)} – {data.year.ends_on ? fmtDate(data.year.ends_on) : "present"}
              {data.year.status !== "active" && <span className="bg-chip bg-chip-gray">History</span>}
            </span>
          </div>

          {sources.length > 1 && (
            <div className="bg-tabs">
              {sources.map((f) => (
                <button key={f.key} type="button" className={`bg-tab ${source === f.key ? "on" : ""}`} onClick={() => setSource(f.key)}>{f.label}</button>
              ))}
            </div>
          )}

          {mine && (
            <div className="bg-stats">
              <div className="bg-stat bg-stat-card"><span>Allocated</span><b>{formatRs(mine.allocated)}</b><small>{mine.holder.name}</small></div>
              <div className="bg-stat bg-stat-card"><span>Given below</span><b>{formatRs(mine.sub_allocated)}</b><small>To sub-budgets</small></div>
              <div className="bg-stat bg-stat-card"><span>Reserved</span><b>{formatRs(mine.reserved)}</b><small>Submitted, no PO yet</small></div>
              <div className="bg-stat bg-stat-card"><span>Spent (PO)</span><b>{formatRs(mine.spent)}</b><small>Actual PO amounts</small></div>
              <div className={`bg-stat bg-stat-card ${mine.available < 0 ? "bg-stat-neg" : "bg-stat-pos"}`}><span>Available</span><b>{formatRs(mine.available)}</b><small>{mine.available < 0 ? "Overspent" : "Left to use"}</small></div>
            </div>
          )}

          {mine?.access === "member" && mine.my_usage && (
            <div className="bg-info bg-info-strong">
              You use <strong>{mine.holder.name}</strong>'s budget. Your own requests: {formatRs(mine.my_usage.reserved)} reserved,
              {" "}{formatRs(mine.my_usage.spent)} spent across {mine.my_usage.request_count} request{mine.my_usage.request_count === 1 ? "" : "s"}.
            </div>
          )}

          <div className="bg-card">
            <div className="bg-card-head">
              <h2>{source} budget breakdown</h2>
              {mine && <div className="bg-card-actions"><ReportButtons params={{ budget_id: mine.id }} /></div>}
            </div>
            <BudgetTree budgets={budgets} readOnly onView={setDetails} emptyText="No budget for this funding source." />
          </div>
        </>
      )}

      {details && <BudgetDetailsModal budget={details} yearLabel={data?.year?.label} onClose={() => setDetails(null)} />}
    </div>
  );
}
