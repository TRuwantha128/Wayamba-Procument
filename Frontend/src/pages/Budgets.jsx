import { useCallback, useEffect, useMemo, useState } from "react";
import { Wallet, Plus, RotateCcw, Settings2, CalendarClock, X, Search } from "lucide-react";
import { budgetEndpoints, formatRs } from "../api/budgetEndpoints";
import { dialog } from "../utils/dialog";
import { BudgetTree, BudgetDetailsModal, YearMenu, ReportButtons, roleLabel } from "../components/BudgetTree";
import "./Budgets.css";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const fmtDate = (d) => (d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "");
const describeReset = (mmdd) => {
  if (!mmdd) return null;
  const [m, d] = mmdd.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]}`;
};

function BudgetForm({ mode, initial, parentPreset, budgets, fundingSource, onClose, onSaved }) {
  const isEdit = mode === "edit";
  const [accounts, setAccounts] = useState([]);
  const [holderId, setHolderId] = useState(initial?.holder.id || "");
  const [parentId, setParentId] = useState(initial?.parent_budget_id || parentPreset?.id || "");
  const [amount, setAmount] = useState(initial ? String(initial.allocated) : "");
  const [members, setMembers] = useState(new Set((initial?.members || []).map((m) => m.id)));
  const [note, setNote] = useState(initial?.note || "");
  const [holderSearch, setHolderSearch] = useState("");
  const [memberSearch, setMemberSearch] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    budgetEndpoints.accounts(fundingSource).then((r) => setAccounts(r.data.accounts || [])).catch(() => setAccounts([]));
  }, [fundingSource]);

  const parentOptions = useMemo(() => {
    if (!isEdit) return budgets;
    const below = new Set([initial.id]);
    let grew = true;
    while (grew) {
      grew = false;
      budgets.forEach((b) => {
        if (b.parent_budget_id && below.has(b.parent_budget_id) && !below.has(b.id)) {
          below.add(b.id);
          grew = true;
        }
      });
    }
    return budgets.filter((b) => !below.has(b.id));
  }, [budgets, isEdit, initial]);

  const parent = budgets.find((b) => b.id === Number(parentId));
  const parentFree = parent
    ? parent.allocated - parent.sub_allocated + (isEdit && initial.parent_budget_id === parent.id ? initial.allocated : 0)
    : null;

  const selectableHolder = accounts.filter((a) => !a.assigned_budget_id);
  const holderMatches = selectableHolder.filter((a) =>
    `${a.name} ${a.email} ${a.role_name} ${a.faculty || ""} ${a.department || ""}`.toLowerCase().includes(holderSearch.toLowerCase())
  );

  const memberCandidates = accounts.filter(
    (a) => a.id !== Number(holderId) && (!a.assigned_budget_id || (isEdit && a.assigned_budget_id === initial.id && a.assigned_as === "member"))
  );
  const memberMatches = memberCandidates.filter((a) =>
    `${a.name} ${a.email} ${a.role_name} ${a.faculty || ""} ${a.department || ""}`.toLowerCase().includes(memberSearch.toLowerCase())
  );

  const toggleMember = (id) =>
    setMembers((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    const value = parseFloat(amount);
    if (!isEdit && !holderId) return setError("Select the account that receives this budget.");
    if (!(value >= 0)) return setError("Enter a valid amount.");
    setSaving(true);
    try {
      const body = {
        amount: value,
        parent_budget_id: parentId ? Number(parentId) : null,
        member_ids: [...members].filter((id) => id !== Number(holderId)),
        note,
      };
      if (isEdit) await budgetEndpoints.update(initial.id, body);
      else await budgetEndpoints.create({ ...body, funding_source: fundingSource, holder_user_id: Number(holderId) });
      onSaved();
    } catch (err) {
      setError(err.response?.data?.message || "Could not save the budget.");
    } finally {
      setSaving(false);
    }
  };

  const holderAccount = accounts.find((a) => a.id === Number(holderId));

  return (
    <div className="bg-overlay" onMouseDown={onClose}>
      <form className="bg-modal" onMouseDown={(e) => e.stopPropagation()} onSubmit={submit} role="dialog" aria-modal="true">
        <div className="bg-modal-head">
          <div>
            <h3>{isEdit ? "Edit budget" : parentPreset ? "Add sub-budget" : "Add budget"}</h3>
            <p>{fundingSource} · {isEdit ? initial.holder.name : parentPreset ? `under ${parentPreset.holder.name}` : "choose an account"}</p>
          </div>
          <button type="button" className="bg-close" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>

        <div className="bg-modal-body bg-form">
          {error && <div className="bg-alert">{error}</div>}

          {!isEdit && (
            <div className="bg-field">
              <label>Account that receives the budget *</label>
              <div className="bg-search"><Search size={15} /><input value={holderSearch} onChange={(e) => setHolderSearch(e.target.value)} placeholder="Search name, role, faculty…" /></div>
              <div className="bg-pick-list">
                {holderMatches.length === 0 && <div className="bg-empty bg-small">No available accounts match.</div>}
                {holderMatches.map((a) => (
                  <label key={a.id} className={`bg-pick ${Number(holderId) === a.id ? "on" : ""}`}>
                    <input type="radio" name="holder" checked={Number(holderId) === a.id} onChange={() => { setHolderId(a.id); setMembers((prev) => { const n = new Set(prev); n.delete(a.id); return n; }); }} />
                    <span className="bg-avatar bg-avatar-sm">{a.name.charAt(0).toUpperCase()}</span>
                    <span className="bg-pick-text"><strong>{a.name}</strong><small>{a.role_name}{a.faculty ? ` · ${a.faculty}` : ""}{a.department ? ` · ${a.department}` : ""}</small></span>
                  </label>
                ))}
              </div>
              <small className="bg-hint">Accounts that already have or use a {fundingSource} budget this year are hidden.</small>
            </div>
          )}

          <div className="bg-field-row">
            <div className="bg-field">
              <label>Amount (Rs.) *</label>
              <input type="number" min="0" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" required />
              {parentFree !== null && <small className="bg-hint">{parent.holder.name} can still give {formatRs(parentFree)}</small>}
              {isEdit && initial.sub_allocated > 0 && <small className="bg-hint">Minimum {formatRs(initial.sub_allocated)} (already given below)</small>}
            </div>
            <div className="bg-field">
              <label>Comes out of (parent budget)</label>
              <select value={parentId} onChange={(e) => setParentId(e.target.value)}>
                <option value="">— None (top-level budget) —</option>
                {parentOptions.map((b) => (
                  <option key={b.id} value={b.id}>{b.holder.name} — {roleLabel(b.holder.role)}</option>
                ))}
              </select>
              <small className="bg-hint">A sub-budget is taken from the parent's amount.</small>
            </div>
          </div>

          <div className="bg-field">
            <label>Accounts under this budget <span className="bg-count">{members.size} selected</span></label>
            <small className="bg-hint bg-hint-top">
              These accounts have no budget of their own and will use {holderAccount?.name || (isEdit ? initial.holder.name : "this account")}'s budget.
            </small>
            <div className="bg-search"><Search size={15} /><input value={memberSearch} onChange={(e) => setMemberSearch(e.target.value)} placeholder="Search accounts…" /></div>
            <div className="bg-pick-list bg-pick-list-multi">
              {memberMatches.length === 0 && <div className="bg-empty bg-small">No available accounts match.</div>}
              {memberMatches.map((a) => (
                <label key={a.id} className={`bg-pick ${members.has(a.id) ? "on" : ""}`}>
                  <input type="checkbox" checked={members.has(a.id)} onChange={() => toggleMember(a.id)} />
                  <span className="bg-avatar bg-avatar-sm">{a.name.charAt(0).toUpperCase()}</span>
                  <span className="bg-pick-text"><strong>{a.name}</strong><small>{a.role_name}{a.faculty ? ` · ${a.faculty}` : ""}{a.department ? ` · ${a.department}` : ""}</small></span>
                </label>
              ))}
            </div>
          </div>

          <div className="bg-field">
            <label>Note (optional)</label>
            <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder="e.g. Approved in the annual procurement plan" />
          </div>
        </div>

        <div className="bg-modal-foot">
          <button type="button" className="bg-btn bg-btn-ghost" onClick={onClose}>Cancel</button>
          <button type="submit" className="bg-btn bg-btn-primary" disabled={saving}>{saving ? "Saving…" : isEdit ? "Save changes" : "Add budget"}</button>
        </div>
      </form>
    </div>
  );
}

function SettingsModal({ meta, onClose, onSaved }) {
  const initial = meta.auto_reset_date || "";
  const [enabled, setEnabled] = useState(!!initial);
  const [month, setMonth] = useState(initial ? Number(initial.split("-")[0]) : 1);
  const [day, setDay] = useState(initial ? Number(initial.split("-")[1]) : 1);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const daysInMonth = new Date(2025, month, 0).getDate();

  const save = async () => {
    setSaving(true);
    setError("");
    try {
      const value = enabled ? `${String(month).padStart(2, "0")}-${String(Math.min(day, daysInMonth)).padStart(2, "0")}` : "";
      await budgetEndpoints.updateSettings({ auto_reset_date: value });
      onSaved();
    } catch (err) {
      setError(err.response?.data?.message || "Could not save settings.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-overlay" onMouseDown={onClose}>
      <div className="bg-modal bg-modal-sm" onMouseDown={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="bg-modal-head">
          <div><h3>Yearly reset</h3><p>When a new budget year should start</p></div>
          <button type="button" className="bg-close" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>
        <div className="bg-modal-body bg-form">
          {error && <div className="bg-alert">{error}</div>}
          <label className="bg-switch">
            <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
            <span className="bg-switch-track"><span /></span>
            <span><strong>Reset automatically every year</strong><small>If off, the year only changes when you press “Reset year”.</small></span>
          </label>
          {enabled && (
            <div className="bg-field-row">
              <div className="bg-field">
                <label>Month</label>
                <select value={month} onChange={(e) => setMonth(Number(e.target.value))}>
                  {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
                </select>
              </div>
              <div className="bg-field">
                <label>Day</label>
                <select value={Math.min(day, daysInMonth)} onChange={(e) => setDay(Number(e.target.value))}>
                  {Array.from({ length: month === 2 ? 28 : daysInMonth }, (_, i) => i + 1).map((d) => <option key={d} value={d}>{d}</option>)}
                </select>
              </div>
            </div>
          )}
          <div className="bg-info">
            On reset, a new year starts with every figure at zero. The old year is kept as read-only history, and requests
            already reserved stay on the old year's budget until their PO is generated.
          </div>
        </div>
        <div className="bg-modal-foot">
          <button type="button" className="bg-btn bg-btn-ghost" onClick={onClose}>Cancel</button>
          <button type="button" className="bg-btn bg-btn-primary" onClick={save} disabled={saving}>{saving ? "Saving…" : "Save"}</button>
        </div>
      </div>
    </div>
  );
}

export default function Budgets() {
  const [meta, setMeta] = useState(null);
  const [source, setSource] = useState("MPP");
  const [yearId, setYearId] = useState(null);
  const [data, setData] = useState({ year: null, budgets: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [form, setForm] = useState(null);
  const [details, setDetails] = useState(null);
  const [showSettings, setShowSettings] = useState(false);

  const loadMeta = useCallback(async () => {
    try {
      const r = await budgetEndpoints.meta();
      setMeta(r.data);
      return r.data;
    } catch (err) {
      setError(err.response?.data?.message || "Could not load budgets.");
      return null;
    }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const r = await budgetEndpoints.list(source, yearId);
      setData(r.data);
    } catch (err) {
      setError(err.response?.data?.message || "Could not load budgets.");
    } finally {
      setLoading(false);
    }
  }, [source, yearId]);

  useEffect(() => { loadMeta(); }, [loadMeta]);
  useEffect(() => { load(); }, [load]);

  const isActiveYear = data.year?.status === "active";

  const totals = useMemo(() => {
    const ids = new Set(data.budgets.map((b) => b.id));
    const tops = data.budgets.filter((b) => !b.parent_budget_id || !ids.has(b.parent_budget_id));
    const allocated = tops.reduce((s, b) => s + b.allocated, 0);
    const reserved = data.budgets.reduce((s, b) => s + b.reserved, 0);
    const spent = data.budgets.reduce((s, b) => s + b.spent, 0);
    return { allocated, reserved, spent, available: allocated - reserved - spent, count: data.budgets.length };
  }, [data.budgets]);

  const onDelete = async (b) => {
    const ok = await dialog.confirm(`Remove the ${source} budget of ${b.holder.name}? Accounts under it will no longer have a budget.`, {
      title: "Delete budget?", tone: "danger", confirmText: "Delete",
    });
    if (!ok) return;
    try {
      await budgetEndpoints.remove(b.id);
      load();
    } catch (err) {
      dialog.alert(err.response?.data?.message || "Could not delete the budget.");
    }
  };

  const onReset = async () => {
    const ok = await dialog.confirm(
      "A new budget year starts today with all budgets and figures at zero. The current year is saved as read-only history, and requests already reserved stay on it until their PO is generated. You will need to add this year's budgets again.",
      { title: "Reset budget year now?", tone: "danger", confirmText: "Reset year" }
    );
    if (!ok) return;
    try {
      await budgetEndpoints.reset("Manual reset");
      setYearId(null);
      await loadMeta();
      load();
      dialog.alert("A new budget year has started.", { title: "Year reset", tone: "success" });
    } catch (err) {
      dialog.alert(err.response?.data?.message || "Could not reset the year.");
    }
  };

  const autoReset = describeReset(meta?.auto_reset_date);

  return (
    <div className="bg-page">
      <div className="bg-hero">
        <div className="bg-hero-left">
          <div className="bg-hero-icon"><Wallet size={24} /></div>
          <div>
            <h1>Budgets</h1>
            <p>Give budgets to accounts, place accounts under them, and follow how the money is used.</p>
          </div>
        </div>
        <div className="bg-hero-right">
          <YearMenu years={meta?.years || []} value={yearId || data.year?.id} onChange={setYearId} />
          <button type="button" className="bg-btn bg-btn-glass" onClick={() => setShowSettings(true)}><Settings2 size={15} /> Reset settings</button>
          {isActiveYear && <button type="button" className="bg-btn bg-btn-glass-danger" onClick={onReset}><RotateCcw size={15} /> Reset year</button>}
        </div>
      </div>

      <div className="bg-yearbar">
        <CalendarClock size={16} />
        {data.year && (
          <span>
            <strong>{data.year.label}</strong> · {fmtDate(data.year.starts_on)} – {data.year.ends_on ? fmtDate(data.year.ends_on) : "present"}
            {!isActiveYear && <span className="bg-chip bg-chip-gray">Read-only history</span>}
          </span>
        )}
        <span className="bg-yearbar-right">
          {autoReset
            ? <>Auto-reset every <strong>{autoReset}</strong>{meta?.next_auto_reset ? ` · next on ${fmtDate(meta.next_auto_reset)}` : ""}</>
            : "Auto-reset is off — reset manually"}
        </span>
      </div>

      <div className="bg-tabs">
        {(meta?.funding_sources || [{ key: "MPP", label: "MPP" }]).map((f) => (
          <button key={f.key} type="button" className={`bg-tab ${source === f.key ? "on" : ""}`} onClick={() => setSource(f.key)}>{f.label}</button>
        ))}
      </div>

      <div className="bg-stats">
        <div className="bg-stat bg-stat-card"><span>Total allocated</span><b>{formatRs(totals.allocated)}</b><small>{totals.count} budget{totals.count === 1 ? "" : "s"}</small></div>
        <div className="bg-stat bg-stat-card"><span>Reserved</span><b>{formatRs(totals.reserved)}</b><small>Submitted, no PO yet</small></div>
        <div className="bg-stat bg-stat-card"><span>Spent (PO)</span><b>{formatRs(totals.spent)}</b><small>Actual PO amounts</small></div>
        <div className={`bg-stat bg-stat-card ${totals.available < 0 ? "bg-stat-neg" : "bg-stat-pos"}`}><span>Available</span><b>{formatRs(totals.available)}</b><small>Across all budgets</small></div>
      </div>

      <div className="bg-card">
        <div className="bg-card-head">
          <h2>{source} budgets</h2>
          <div className="bg-card-actions">
            {data.budgets.length > 0 && <ReportButtons params={{ funding_source: source, year_id: data.year?.id }} />}
            {isActiveYear && <button type="button" className="bg-btn bg-btn-primary" onClick={() => setForm({ mode: "create" })}><Plus size={15} /> Add budget</button>}
          </div>
        </div>
        {error && <div className="bg-alert bg-m">{error}</div>}
        {loading ? (
          <div className="bg-empty">Loading…</div>
        ) : (
          <BudgetTree
            budgets={data.budgets}
            readOnly={!isActiveYear}
            onView={setDetails}
            onEdit={(b) => setForm({ mode: "edit", initial: b })}
            onAddChild={(b) => setForm({ mode: "create", parentPreset: b })}
            onDelete={onDelete}
            emptyText={isActiveYear ? `No ${source} budgets yet. Press “Add budget” to give the first one.` : "No budgets were set in this year."}
          />
        )}
      </div>

      {form && (
        <BudgetForm
          mode={form.mode}
          initial={form.initial}
          parentPreset={form.parentPreset}
          budgets={data.budgets}
          fundingSource={source}
          onClose={() => setForm(null)}
          onSaved={() => { setForm(null); load(); }}
        />
      )}
      {details && <BudgetDetailsModal budget={details} yearLabel={data.year?.label} onClose={() => setDetails(null)} />}
      {showSettings && meta && (
        <SettingsModal meta={meta} onClose={() => setShowSettings(false)} onSaved={() => { setShowSettings(false); loadMeta(); }} />
      )}
    </div>
  );
}
