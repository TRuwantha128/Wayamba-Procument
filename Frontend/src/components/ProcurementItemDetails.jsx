import { useEffect, useState } from "react";
import {
  X, FileText, User, Building2, CalendarDays, Wallet, CheckCircle2, Clock, XCircle,
  Package, Plus, Layers, AlertTriangle, ClipboardList,
} from "lucide-react";
import { loadRequestDetail, RequestDocuments } from "./RequestDocuments";
import { budgetEndpoints, formatRs } from "../api/budgetEndpoints";
import UrgentBadge, { UrgentReason } from "./UrgentBadge";
import "./ProcurementPanels.css";

const fmtDate = (d) => (d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—");
const roleLabel = (r) => String(r || "").replace(/_/g, " ").toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());

export default function ProcurementItemDetails({ item, availableItems = [], bundledIds = [], onAdd, onAddMany, onClose }) {
  const [request, setRequest] = useState(null);
  const [budget, setBudget] = useState(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("items");

  useEffect(() => {
    if (!item) return;
    setRequest(null);
    setError("");
    setTab("items");
    loadRequestDetail(item.requestDbId, true)
      .then(setRequest)
      .catch(() => setError("Could not load the full request."));
    budgetEndpoints.forRequest(item.requestDbId).then((r) => setBudget(r.data?.budget ? r.data : null)).catch(() => setBudget(null));
  }, [item]);

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  if (!item) return null;

  const items = request?.items || [];
  const free = availableItems.filter((a) => a.requestDbId === item.requestDbId);
  const freeIds = new Set(free.map((a) => a.item_id));
  const bundled = new Set(bundledIds);
  const addable = free.filter((a) => !bundled.has(a.id));
  const total = items.reduce((s, i) => s + (parseFloat(i.estimated_cost) || 0), 0);
  const route = (request?.approval_route || []).filter((s) => s.stage === "APPROVAL" || s.decision !== "PENDING");
  const docsCount = (request?.attachment_files || []).length;

  const stateOf = (ri) => {
    if (bundled.has(`${item.requestDbId}-${ri.id}`)) return { cls: "bundle", text: "In your bundle" };
    if (freeIds.has(ri.id)) return { cls: "free", text: "Waiting for a job" };
    return { cls: "job", text: "Already in a job" };
  };

  return (
    <div className="pd-overlay" onMouseDown={onClose}>
      <div className="pd-modal" onMouseDown={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="pd-head">
          <div className="pd-head-main">
            <div className="pd-head-icon"><Package size={22} /></div>
            <div>
              <div className="pd-head-top">
                <span className="pd-reqid">{item.request_id}</span>
                <UrgentBadge request={item} />
                {budget?.over && <span className="pd-pill pd-pill-red">Over budget</span>}
              </div>
              <h3>{item.item_name}</h3>
              <p>Qty {item.quantity ?? "—"} · {formatRs(item.estimated_cost)}</p>
            </div>
          </div>
          <button type="button" className="pd-close" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>

        <div className="pd-body">
          {error && <div className="pd-alert"><AlertTriangle size={16} /> {error}</div>}
          <UrgentReason request={item} />

          <div className="pd-facts">
            <div><User size={15} /><span>Requester</span><b>{request?.requester_name || item.requester_name || "—"}</b></div>
            <div><Building2 size={15} /><span>Department</span><b>{item.department || request?.department || "No Department"}</b></div>
            <div><CalendarDays size={15} /><span>Required by</span><b>{fmtDate(request?.required_date)}</b></div>
            <div><Wallet size={15} /><span>Funding</span><b>{request?.funding_source || "—"}</b></div>
          </div>

          {budget?.budget && (
            <div className={`pd-budget ${budget.over ? "over" : ""}`}>
              <Wallet size={16} />
              <span>
                {budget.budget.funding_source} budget of <b>{budget.budget.holder.name}</b>: {formatRs(budget.available_excluding_this)} available before this request
                {budget.over ? " — this request is over the budget" : ""}
              </span>
            </div>
          )}

          <div className="pd-tabs">
            <button type="button" className={tab === "items" ? "on" : ""} onClick={() => setTab("items")}><Layers size={15} /> Items ({items.length || "…"})</button>
            <button type="button" className={tab === "details" ? "on" : ""} onClick={() => setTab("details")}><FileText size={15} /> Details</button>
            <button type="button" className={tab === "docs" ? "on" : ""} onClick={() => setTab("docs")}><ClipboardList size={15} /> Documents{request ? ` (${docsCount})` : ""}</button>
            <button type="button" className={tab === "trail" ? "on" : ""} onClick={() => setTab("trail")}><CheckCircle2 size={15} /> Approvals</button>
          </div>

          {tab === "items" && (
            <div className="pd-items">
              {!request && <p className="pd-muted">Loading…</p>}
              {items.map((ri, idx) => {
                const st = stateOf(ri);
                const selected = Number(ri.id) === Number(item.item_id);
                const avail = free.find((a) => a.item_id === ri.id);
                return (
                  <div key={ri.id} className={`pd-item ${selected ? "selected" : ""}`}>
                    <span className="pd-item-no">{idx + 1}</span>
                    <div className="pd-item-main">
                      <strong>{ri.item_name}</strong>
                      <span className="pd-muted">Qty {ri.quantity} · {formatRs(ri.estimated_cost)} · {ri.item_type === "IT" ? "IT" : "Non-IT"}</span>
                    </div>
                    <span className={`pd-state pd-state-${st.cls}`}>{st.text}</span>
                    {avail && st.cls === "free" && (
                      <button type="button" className="pd-btn pd-btn-sm" onClick={() => onAdd(avail)}><Plus size={14} /> Add</button>
                    )}
                  </div>
                );
              })}
              {items.length > 0 && (
                <div className="pd-items-total"><span>Request total</span><b>{formatRs(total)}</b></div>
              )}
            </div>
          )}

          {tab === "details" && (
            <div className="pd-details">
              {items.filter((ri) => Number(ri.id) === Number(item.item_id)).concat(item.item_id ? [] : [item]).slice(0, 1).map((ri) => (
                <div key="sel" className="pd-spec">
                  <div><span>Description</span><p>{ri.item_description || "—"}</p></div>
                  <div><span>Technical specifications</span><p>{ri.technical_specifications || "—"}</p></div>
                  <div className="pd-spec-row">
                    <div><span>Spec reference</span><p>{ri.specification_reference || "—"}</p></div>
                    <div><span>Drawing reference</span><p>{ri.drawing_reference || "—"}</p></div>
                  </div>
                </div>
              ))}
              <div className="pd-just">
                <span>Justification</span>
                <p>{request?.justification || "—"}</p>
              </div>
            </div>
          )}

          {tab === "docs" && (
            <div className="pd-docs-tab">
              {request ? <RequestDocuments request={request} /> : <p className="pd-muted">Loading…</p>}
            </div>
          )}

          {tab === "trail" && (
            <ol className="pd-trail">
              {route.length === 0 && <p className="pd-muted">{request ? "No approval steps recorded." : "Loading…"}</p>}
              {route.map((s) => {
                const Icon = s.decision === "APPROVED" ? CheckCircle2 : s.decision === "REJECTED" ? XCircle : Clock;
                return (
                  <li key={s.id} className={`pd-trail-step ${String(s.decision || "").toLowerCase()}`}>
                    <span className="pd-trail-icon"><Icon size={16} /></span>
                    <div>
                      <strong>{s.approver_name}</strong>
                      <span className="pd-muted"> · {s.role_label || roleLabel(s.role)}{s.stage === "SPEC_REVIEW" ? " · Spec review" : ""}</span>
                      <div className="pd-muted pd-small">
                        {roleLabel(s.decision)}{s.decided_at ? ` on ${fmtDate(s.decided_at)}` : ""}
                      </div>
                      {s.comments && <div className="pd-comment">“{s.comments}”</div>}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </div>

        <div className="pd-foot">
          <button type="button" className="pd-btn pd-btn-ghost" onClick={onClose}>Close</button>
          {addable.length > 1 && (
            <button type="button" className="pd-btn pd-btn-ghost" onClick={() => onAddMany(addable)}>
              <Layers size={15} /> Add all {addable.length} waiting items
            </button>
          )}
          {!bundled.has(item.id) && freeIds.has(item.item_id) && (
            <button type="button" className="pd-btn pd-btn-primary" onClick={() => onAdd(item)}>
              <Plus size={15} /> Add this item to the job
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
