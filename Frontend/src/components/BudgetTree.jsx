import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronRight, ChevronDown, Eye, Pencil, Plus, Trash2, Users, X, AlertTriangle, CalendarRange, Check, FileSpreadsheet, FileText } from "lucide-react";
import { budgetEndpoints, formatRs, downloadBudgetReport } from "../api/budgetEndpoints";
import "../pages/Budgets.css";

const fmtShort = (d) => (d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "");

export function YearMenu({ years = [], value, onChange }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const current = years.find((y) => Number(y.id) === Number(value)) || years[0];

  useEffect(() => {
    if (!open) return undefined;
    const down = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    const key = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", down);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("mousedown", down); document.removeEventListener("keydown", key); };
  }, [open]);

  if (!current) return null;
  return (
    <div className="bg-ym" ref={ref}>
      <button type="button" className={`bg-ym-btn ${open ? "open" : ""}`} onClick={() => setOpen((o) => !o)} aria-haspopup="listbox" aria-expanded={open}>
        <CalendarRange size={16} />
        <span className="bg-ym-text">
          <strong>{current.label}</strong>
          <small>{current.status === "active" ? "Current year" : "History"}</small>
        </span>
        <ChevronDown size={15} className="bg-ym-caret" />
      </button>
      {open && (
        <div className="bg-ym-menu" role="listbox">
          <div className="bg-ym-head">Budget years</div>
          {years.map((y) => {
            const on = Number(y.id) === Number(current.id);
            return (
              <button
                key={y.id}
                type="button"
                role="option"
                aria-selected={on}
                className={`bg-ym-opt ${on ? "on" : ""}`}
                onClick={() => { onChange(Number(y.id)); setOpen(false); }}
              >
                <span className={`bg-ym-dot ${y.status === "active" ? "live" : ""}`} />
                <span className="bg-ym-opt-text">
                  <strong>{y.label}</strong>
                  <small>{fmtShort(y.starts_on)} – {y.ends_on ? fmtShort(y.ends_on) : "present"}</small>
                </span>
                {y.status === "active" ? <span className="bg-chip bg-chip-blue">Current</span> : <span className="bg-chip bg-chip-gray">Closed</span>}
                {on && <Check size={15} className="bg-ym-check" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function ReportButtons({ params, small = false }) {
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState("");
  const run = async (format) => {
    setBusy(format);
    setError("");
    try {
      await downloadBudgetReport(format, params);
    } catch {
      setError("Could not create the report.");
    } finally {
      setBusy(null);
    }
  };
  return (
    <span className="bg-report-btns">
      <button type="button" className={`bg-btn bg-btn-ghost bg-btn-excel ${small ? "bg-btn-sm" : ""}`} disabled={!!busy} onClick={() => run("xlsx")}>
        <FileSpreadsheet size={15} /> {busy === "xlsx" ? "Preparing…" : "Excel"}
      </button>
      <button type="button" className={`bg-btn bg-btn-ghost bg-btn-pdf ${small ? "bg-btn-sm" : ""}`} disabled={!!busy} onClick={() => run("pdf")}>
        <FileText size={15} /> {busy === "pdf" ? "Preparing…" : "PDF"}
      </button>
      {error && <span className="bg-report-err">{error}</span>}
    </span>
  );
}

export const roleLabel = (role) =>
  String(role || "").replace(/_/g, " ").toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());

export const usagePct = (b) => {
  const pool = b.allocated - b.sub_allocated;
  if (pool <= 0) return b.reserved + b.spent > 0 ? 100 : 0;
  return Math.min(100, ((b.reserved + b.spent) / pool) * 100);
};

export const buildTree = (budgets) => {
  const ids = new Set(budgets.map((b) => b.id));
  const children = new Map();
  budgets.forEach((b) => {
    const key = b.parent_budget_id && ids.has(b.parent_budget_id) ? b.parent_budget_id : 0;
    if (!children.has(key)) children.set(key, []);
    children.get(key).push(b);
  });
  return children;
};

export const downloadCsv = (filename, header, rows) => {
  const esc = (v) => {
    const s = v === null || v === undefined ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = [header, ...rows].map((r) => r.map(esc).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
};

function BudgetRow({ budget, depth, childrenMap, expanded, toggle, readOnly, onView, onEdit, onAddChild, onDelete }) {
  const kids = childrenMap.get(budget.id) || [];
  const open = expanded.has(budget.id);
  const pct = usagePct(budget);
  const tone = budget.available < 0 ? "neg" : pct >= 85 ? "warn" : "ok";

  return (
    <>
      <tr className={`bg-row bg-depth-${Math.min(depth, 4)} ${budget.available < 0 ? "bg-row-neg" : ""}`}>
        <td>
          <div className="bg-account" style={{ paddingLeft: depth * 22 }}>
            {kids.length > 0 ? (
              <button type="button" className="bg-caret" onClick={() => toggle(budget.id)} aria-label={open ? "Collapse" : "Expand"}>
                {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
              </button>
            ) : (
              <span className="bg-caret-space" />
            )}
            <span className="bg-avatar">{(budget.holder.name || "?").charAt(0).toUpperCase()}</span>
            <div className="bg-account-text">
              <strong>{budget.holder.name}</strong>
              <span>
                {roleLabel(budget.holder.role)}
                {budget.holder.faculty ? ` · ${budget.holder.faculty}` : ""}
                {budget.holder.department ? ` · ${budget.holder.department}` : ""}
              </span>
              <div className="bg-chips">
                {budget.members?.length > 0 && (
                  <span className="bg-chip"><Users size={12} /> {budget.members.length} under this budget</span>
                )}
                {kids.length > 0 && <span className="bg-chip bg-chip-blue">{kids.length} sub-budget{kids.length > 1 ? "s" : ""}</span>}
                {budget.access === "member" && <span className="bg-chip bg-chip-amber">You use this budget</span>}
              </div>
            </div>
          </div>
        </td>
        <td className="bg-num">
          {formatRs(budget.allocated)}
          {budget.sub_allocated > 0 && <small>{formatRs(budget.sub_allocated)} given below</small>}
        </td>
        <td className="bg-num bg-muted">{formatRs(budget.reserved)}</td>
        <td className="bg-num">{formatRs(budget.spent)}</td>
        <td className={`bg-num bg-avail bg-${tone}`}>
          {formatRs(budget.available)}
          <div className="bg-meter"><span className={`bg-${tone}`} style={{ width: `${pct}%` }} /></div>
        </td>
        <td>
          <div className="bg-actions">
            <button type="button" className="bg-icon-btn" title="View details" onClick={() => onView(budget)}><Eye size={15} /></button>
            {!readOnly && (
              <>
                <button type="button" className="bg-icon-btn" title="Edit" onClick={() => onEdit(budget)}><Pencil size={15} /></button>
                <button type="button" className="bg-icon-btn" title="Add sub-budget" onClick={() => onAddChild(budget)}><Plus size={15} /></button>
                <button type="button" className="bg-icon-btn bg-danger" title="Delete" onClick={() => onDelete(budget)}><Trash2 size={15} /></button>
              </>
            )}
          </div>
        </td>
      </tr>
      {open && kids.map((k) => (
        <BudgetRow
          key={k.id}
          budget={k}
          depth={depth + 1}
          childrenMap={childrenMap}
          expanded={expanded}
          toggle={toggle}
          readOnly={readOnly}
          onView={onView}
          onEdit={onEdit}
          onAddChild={onAddChild}
          onDelete={onDelete}
        />
      ))}
    </>
  );
}

export function BudgetTree({ budgets, readOnly = true, onView, onEdit, onAddChild, onDelete, emptyText }) {
  const childrenMap = useMemo(() => buildTree(budgets), [budgets]);
  const [expanded, setExpanded] = useState(() => new Set(budgets.map((b) => b.id)));

  useEffect(() => {
    setExpanded(new Set(budgets.map((b) => b.id)));
  }, [budgets]);

  const toggle = (id) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const roots = childrenMap.get(0) || [];
  if (!roots.length) return <div className="bg-empty">{emptyText || "No budgets yet."}</div>;

  return (
    <div className="bg-table-wrap">
      <table className="bg-table">
        <thead>
          <tr>
            <th>Account</th>
            <th className="bg-num">Allocated</th>
            <th className="bg-num">Reserved</th>
            <th className="bg-num">Spent (PO)</th>
            <th className="bg-num">Available</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {roots.map((b) => (
            <BudgetRow
              key={b.id}
              budget={b}
              depth={0}
              childrenMap={childrenMap}
              expanded={expanded}
              toggle={toggle}
              readOnly={readOnly}
              onView={onView}
              onEdit={onEdit || (() => {})}
              onAddChild={onAddChild || (() => {})}
              onDelete={onDelete || (() => {})}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}

const STATUS_LABEL = (s) => roleLabel(s);

export function BudgetDetailsModal({ budget, yearLabel, onClose }) {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!budget) return;
    setRows(null);
    setError("");
    budgetEndpoints
      .commitments(budget.id)
      .then((r) => setRows(r.data.commitments || []))
      .catch((e) => setError(e.response?.data?.message || "Could not load requests"));
  }, [budget]);

  if (!budget) return null;

  const people = [
    { ...budget.holder, is_holder: true },
    ...(budget.members || []),
  ].filter((p) => p.id);

  return (
    <div className="bg-overlay" onMouseDown={onClose}>
      <div className="bg-modal bg-modal-wide" onMouseDown={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="bg-modal-head">
          <div>
            <h3>{budget.holder.name}</h3>
            <p>{budget.funding_source} budget{yearLabel ? ` · ${yearLabel}` : ""}{budget.note ? ` · ${budget.note}` : ""}</p>
          </div>
          <button type="button" className="bg-close" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>

        <div className="bg-modal-body">
          <div className="bg-stats bg-stats-5">
            <div className="bg-stat"><span>Allocated</span><b>{formatRs(budget.allocated)}</b></div>
            <div className="bg-stat"><span>Given below</span><b>{formatRs(budget.sub_allocated)}</b></div>
            <div className="bg-stat"><span>Reserved</span><b>{formatRs(budget.reserved)}</b></div>
            <div className="bg-stat"><span>Spent (PO)</span><b>{formatRs(budget.spent)}</b></div>
            <div className={`bg-stat ${budget.available < 0 ? "bg-stat-neg" : "bg-stat-pos"}`}><span>Available</span><b>{formatRs(budget.available)}</b></div>
          </div>

          {budget.available < 0 && (
            <div className="bg-alert"><AlertTriangle size={16} /> This budget is overspent by {formatRs(-budget.available)}.</div>
          )}

          <h4 className="bg-sub">Who uses this budget</h4>
          <div className="bg-table-wrap">
            <table className="bg-table bg-table-compact">
              <thead>
                <tr><th>Account</th><th className="bg-num">Reserved</th><th className="bg-num">Spent (PO)</th><th className="bg-num">Requests</th></tr>
              </thead>
              <tbody>
                {people.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <strong>{p.name}</strong> {p.is_holder && <span className="bg-chip bg-chip-blue">Budget holder</span>}
                      <div className="bg-muted bg-small">{roleLabel(p.role)}{p.department ? ` · ${p.department}` : ""}</div>
                    </td>
                    <td className="bg-num">{formatRs(p.reserved)}</td>
                    <td className="bg-num">{formatRs(p.spent)}</td>
                    <td className="bg-num">{p.request_count || 0}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="bg-sub-row">
            <h4 className="bg-sub">Requests on this budget</h4>
            <ReportButtons small params={{ budget_id: budget.id }} />
          </div>
          {error && <div className="bg-alert">{error}</div>}
          {!rows && !error && <div className="bg-empty">Loading…</div>}
          {rows && rows.length === 0 && <div className="bg-empty">No requests have used this budget yet.</div>}
          {rows && rows.length > 0 && (
            <div className="bg-table-wrap">
              <table className="bg-table bg-table-compact">
                <thead>
                  <tr>
                    <th>Request</th><th>Requester</th><th>Status</th>
                    <th className="bg-num">Estimate</th><th className="bg-num">PO amount</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const poOver = r.actual !== null && !(r.pending > 0) && r.actual > r.estimate;
                    return (
                      <tr key={r.id} className={r.released ? "bg-row-released" : ""}>
                        <td>
                          <strong>{r.request_id || `#${r.request_db_id}`}</strong>
                          {r.over_budget_ack && <span className="bg-chip bg-chip-amber">Over-budget warning</span>}
                          <div className="bg-muted bg-small">{r.items}</div>
                        </td>
                        <td>{r.requester.name}</td>
                        <td>
                          {r.released
                            ? <span className="bg-status bg-status-gray">Released</span>
                            : r.actual !== null && r.pending > 0
                              ? <span className="bg-status bg-status-blue">Part spent</span>
                              : r.actual !== null
                                ? <span className="bg-status bg-status-green">Spent</span>
                                : <span className="bg-status bg-status-blue">Reserved</span>}
                          <div className="bg-muted bg-small">{STATUS_LABEL(r.status)}</div>
                        </td>
                        <td className="bg-num">{formatRs(r.estimate)}</td>
                        <td className={`bg-num ${poOver ? "bg-neg-text" : ""}`}>
                          {r.actual === null ? "—" : formatRs(r.actual)}
                          {poOver && <small>+{formatRs(r.actual - r.estimate)} over estimate</small>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
