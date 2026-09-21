import { useEffect, useState } from "react";
import { Wallet, AlertTriangle, CheckCircle2 } from "lucide-react";
import { budgetEndpoints, formatRs } from "../api/budgetEndpoints";
import "./BudgetNotice.css";

export default function BudgetNotice({ fundingSource, amount, showAck = false, ack = false, onAck, onResult, compact = false }) {
  const [data, setData] = useState(null);

  useEffect(() => {
    if (!fundingSource) {
      setData(null);
      onResult?.(null);
      return undefined;
    }
    const t = setTimeout(() => {
      budgetEndpoints
        .check(fundingSource, amount || 0)
        .then((r) => {
          const value = r.data?.budget ? r.data : null;
          setData(value);
          onResult?.(value);
        })
        .catch(() => {
          setData(null);
          onResult?.(null);
        });
    }, 350);
    return () => clearTimeout(t);
  }, [fundingSource, amount]);

  if (!data?.budget) return null;

  const { budget, over, shortfall } = data;
  const after = budget.available - (Number(amount) || 0);
  const usedPct = budget.allocated - budget.sub_allocated > 0
    ? Math.min(100, Math.max(0, ((budget.reserved + budget.spent) / (budget.allocated - budget.sub_allocated)) * 100))
    : 100;

  return (
    <div className={`bn ${over ? "bn-over" : "bn-ok"}${compact ? " bn-compact" : ""}`}>
      <div className="bn-head">
        <span className="bn-icon">{over ? <AlertTriangle size={18} /> : <Wallet size={18} />}</span>
        <div className="bn-title">
          <strong>{over ? "This request is over the available budget" : "Budget check"}</strong>
          <span>
            {budget.funding_source} budget of {budget.holder.name}
          </span>
        </div>
        {!over && <CheckCircle2 size={18} className="bn-okmark" />}
      </div>

      <div className="bn-grid">
        <div><span>Available now</span><b>{formatRs(budget.available)}</b></div>
        <div><span>This request</span><b>{formatRs(amount)}</b></div>
        <div><span>After this request</span><b className={after < 0 ? "bn-neg" : ""}>{formatRs(after)}</b></div>
      </div>

      <div className="bn-bar"><span style={{ width: `${usedPct}%` }} /></div>

      {over && (
        <p className="bn-msg">
          It is {formatRs(shortfall)} more than what is left. Estimates can change, so you can still submit it, but
          approvers will see it marked as over budget and may reject it.
        </p>
      )}

      {over && showAck && (
        <label className="bn-ack">
          <input type="checkbox" checked={ack} onChange={(e) => onAck?.(e.target.checked)} />
          <span>I understand this request is over the available budget and I still want to submit it.</span>
        </label>
      )}
    </div>
  );
}

export function RequestBudgetPanel({ data, fundingSource }) {
  if (!data?.budget) {
    if (fundingSource !== "MPP") return null;
    return (
      <div className="bn bn-none">
        <div className="bn-head">
          <span className="bn-icon"><Wallet size={18} /></span>
          <div className="bn-title">
            <strong>No MPP budget linked</strong>
            <span>This requester has no MPP budget set by Supply Branch. Verify the amount manually.</span>
          </div>
        </div>
      </div>
    );
  }

  const { budget, request, available_excluding_this: availableExcl, over, year } = data;
  const needed = (request.actual || 0) + (request.pending ?? (request.actual === null ? request.estimate : 0));
  const after = availableExcl - needed;

  return (
    <div className={`bn ${over ? "bn-over" : "bn-ok"}`}>
      <div className="bn-head">
        <span className="bn-icon">{over ? <AlertTriangle size={18} /> : <Wallet size={18} />}</span>
        <div className="bn-title">
          <strong>{over ? "Over the available budget" : "Within the available budget"}</strong>
          <span>
            {budget.funding_source} budget of {budget.holder.name}
            {year?.label ? ` · ${year.label}` : ""}
          </span>
        </div>
        {request.over_budget_ack && <span className="bn-flag">Submitted with over-budget warning</span>}
      </div>

      <div className="bn-grid bn-grid-4">
        <div><span>Allocated</span><b>{formatRs(budget.allocated)}</b></div>
        <div><span>Available (before this)</span><b>{formatRs(availableExcl)}</b></div>
        <div>
          <span>{request.actual !== null ? (request.pending > 0 ? "PO + still reserved" : "PO amount") : "This request"}</span>
          <b>{formatRs(needed)}</b>
        </div>
        <div><span>After this</span><b className={after < 0 ? "bn-neg" : ""}>{formatRs(after)}</b></div>
      </div>
    </div>
  );
}
