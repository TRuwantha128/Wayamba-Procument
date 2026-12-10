import { useEffect, useMemo, useState } from "react";
import { History, Repeat, AlertTriangle, CheckCircle2, XCircle, Clock, ChevronDown, ChevronRight, FileSpreadsheet } from "lucide-react";
import api from "../api/client";
import { formatRs } from "../api/budgetEndpoints";
import { dialog } from "../utils/dialog";
import "./RepeatOrder.css";

const fmtDate = (d) => (d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "");

export function RepeatOrderPanel({ items, clerks, clerkId, setClerkId, active, setActive, onCreated }) {
  const [data, setData] = useState(null);
  const [choice, setChoice] = useState({});
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(true);

  const ids = useMemo(() => items.map((i) => i.item_id).filter(Boolean), [items]);
  const idKey = ids.join(",");

  useEffect(() => {
    if (!ids.length) { setData(null); return; }
    let alive = true;
    api.get("/procurement/repeat-orders/candidates", { params: { itemIds: idKey } })
      .then((r) => {
        if (!alive) return;
        setData(r.data);
        setChoice((prev) => {
          const next = {};
          (r.data.items || []).forEach((it) => {
            const keep = prev[it.request_item_id];
            const stillThere = keep && it.previous.find((p) => p.po_id === keep.sourcePoId);
            if (stillThere) next[it.request_item_id] = keep;
            else if (it.previous[0]) {
              next[it.request_item_id] = { sourcePoId: it.previous[0].po_id, unitPrice: String(it.previous[0].unit_price), quantity: String(it.quantity) };
            }
          });
          return next;
        });
      })
      .catch(() => alive && setData(null));
    return () => { alive = false; };
  }, [idKey]);

  const withHistory = (data?.items || []).filter((i) => i.previous.length > 0);
  if (!data || withHistory.length === 0) return null;

  const allCovered = (data.items || []).length === ids.length && data.items.every((i) => i.previous.length > 0);
  const picked = data.items.map((i) => ({ item: i, sel: choice[i.request_item_id], src: i.previous.find((p) => p.po_id === choice[i.request_item_id]?.sourcePoId) }));
  const suppliers = [...new Set(picked.filter((p) => p.src).map((p) => p.src.supplier_name))];
  const total = picked.reduce((s, p) => s + (parseFloat(p.sel?.unitPrice) || 0) * (parseFloat(p.sel?.quantity) || 0), 0);
  const overLimit = data.max_total > 0 && total > data.max_total;
  const ready = allCovered && reason.trim().length >= 10 && clerkId && !overLimit &&
    picked.every((p) => p.src && parseFloat(p.sel.unitPrice) > 0 && Number.isInteger(Number(p.sel.quantity)) && Number(p.sel.quantity) > 0);

  const setField = (itemId, field, value) =>
    setChoice((prev) => ({ ...prev, [itemId]: { ...prev[itemId], [field]: value } }));

  const pickSource = (it, p) =>
    setChoice((prev) => ({ ...prev, [it.request_item_id]: { sourcePoId: p.po_id, unitPrice: String(p.unit_price), quantity: prev[it.request_item_id]?.quantity || String(it.quantity) } }));

  const submit = async () => {
    setSaving(true);
    setError("");
    try {
      const res = await api.post("/procurement/repeat-orders", {
        reason,
        clerkId: Number(clerkId),
        lines: picked.map((p) => ({
          requestItemId: p.item.request_item_id,
          sourcePoId: p.sel.sourcePoId,
          unitPrice: parseFloat(p.sel.unitPrice),
          quantity: Number(p.sel.quantity),
        })),
      });
      setReason("");
      setActive(false);
      await dialog.alert(
        res.data.auto_approved
          ? `Repeat order ${res.data.job_number} is approved and sent to the manage assistant to generate the purchase order.`
          : `Repeat order ${res.data.job_number} was created and is waiting for approval.`,
        { title: "Repeat order created", tone: "success" }
      );
      onCreated();
    } catch (err) {
      setError(err.response?.data?.message || "Could not create the repeat order.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={`ro-panel ${active ? "active" : ""}`}>
      <button type="button" className="ro-panel-head" onClick={() => setOpen((o) => !o)}>
        <span className="ro-head-icon"><History size={16} /></span>
        <span className="ro-head-text">
          <strong>Bought before in the last {data.months} months</strong>
          <small>{withHistory.length} of {data.items.length} item{data.items.length > 1 ? "s" : ""} in this bundle</small>
        </span>
        {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
      </button>

      {open && (
        <div className="ro-body">
          {data.items.map((it) => (
            <div key={it.request_item_id} className="ro-item">
              <div className="ro-item-title">
                <strong>{it.item_name}</strong>
                <span>{it.request_id} · needs {it.quantity}</span>
              </div>
              {it.previous.length === 0 ? (
                <div className="ro-none">No purchase in the last {data.months} months.</div>
              ) : (
                <div className="ro-history">
                  {it.previous.map((p) => {
                    const on = choice[it.request_item_id]?.sourcePoId === p.po_id;
                    return (
                      <label key={`${p.po_id}-${p.item_name}`} className={`ro-prev ${on && active ? "on" : ""}`}>
                        {active && <input type="radio" name={`ro-${it.request_item_id}`} checked={on} onChange={() => pickSource(it, p)} />}
                        <span className="ro-prev-main">
                          <strong>{p.supplier_name}</strong>
                          <small>{p.po_number} · {p.job_number} · {fmtDate(p.po_date)}</small>
                        </span>
                        <span className="ro-prev-price">
                          <b>{formatRs(p.unit_price)}</b>
                          <small>× {p.quantity}</small>
                        </span>
                      </label>
                    );
                  })}
                  {active && choice[it.request_item_id] && (
                    <div className="ro-edit">
                      <label>
                        Unit price (Rs.)
                        <input type="number" min="0" step="0.01" value={choice[it.request_item_id].unitPrice}
                          onChange={(e) => setField(it.request_item_id, "unitPrice", e.target.value)} />
                      </label>
                      <label>
                        Quantity
                        <input type="number" min="1" step="1" value={choice[it.request_item_id].quantity}
                          onChange={(e) => setField(it.request_item_id, "quantity", e.target.value)} />
                      </label>
                      {(() => {
                        const src = it.previous.find((p) => p.po_id === choice[it.request_item_id].sourcePoId);
                        const diff = src ? (parseFloat(choice[it.request_item_id].unitPrice) || 0) - src.unit_price : 0;
                        if (!src || Math.abs(diff) < 0.005) return <span className="ro-same">Same price as before</span>;
                        return <span className={diff > 0 ? "ro-up" : "ro-down"}>{diff > 0 ? "+" : ""}{formatRs(diff)} per unit vs before</span>;
                      })()}
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}

          {!active ? (
            <button type="button" className="ro-start" disabled={!allCovered} onClick={() => setActive(true)}>
              <Repeat size={15} /> Repeat these purchases instead of a full procurement
            </button>
          ) : null}
          {!allCovered && (
            <p className="ro-hint">To make a repeat order, every item in the bundle must have been bought before. Remove the items without history, or create a normal job.</p>
          )}

          {active && (
            <div className="ro-form">
              {suppliers.length > 1 && (
                <div className="ro-info"><AlertTriangle size={15} /> Items come from {suppliers.length} suppliers — one purchase order will be created per supplier.</div>
              )}
              <div className="ro-summary">
                <span>Repeat order total</span>
                <b className={overLimit ? "ro-up" : ""}>{formatRs(total)}</b>
              </div>
              {overLimit && <div className="ro-error"><AlertTriangle size={15} /> Above the repeat-order limit of {formatRs(data.max_total)}. Use a normal job.</div>}
              <label className="ro-field">
                Reason for repeating *
                <textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500}
                  placeholder="e.g. Same CCTV cable bought in June; supplier confirmed the price by phone on 18 Sept." />
              </label>
              <label className="ro-field">
                Manage assistant *
                <select value={clerkId} onChange={(e) => setClerkId(e.target.value)}>
                  <option value="">Select assistant...</option>
                  {clerks.map((c) => <option key={c.id} value={c.id}>{c.full_name}</option>)}
                </select>
              </label>
              <p className="ro-note">
                {data.can_approve
                  ? "You can approve repeat orders, so this goes straight to the manage assistant for the purchase order."
                  : "This will be sent for approval before the purchase order can be generated."}
                {" "}Quotations, TEC and committee are skipped.
              </p>
              {error && <div className="ro-error"><AlertTriangle size={15} /> {error}</div>}
              <div className="ro-actions">
                <button type="button" className="ro-btn ro-btn-ghost" onClick={() => setActive(false)}>Back to normal job</button>
                <button type="button" className="ro-btn ro-btn-primary" disabled={!ready || saving} onClick={submit}>
                  <Repeat size={15} /> {saving ? "Creating…" : "Create repeat order"}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

const STATUS = {
  PENDING_APPROVAL: { cls: "pending", label: "Waiting for approval", Icon: Clock },
  APPROVED: { cls: "approved", label: "Approved", Icon: CheckCircle2 },
  REJECTED: { cls: "rejected", label: "Rejected", Icon: XCircle },
};

export function RepeatOrdersBoard({ refreshKey, onChanged }) {
  const [data, setData] = useState(null);
  const [openId, setOpenId] = useState(null);
  const [busy, setBusy] = useState(null);
  const [rejectFor, setRejectFor] = useState(null);
  const [rejectNote, setRejectNote] = useState("");

  const load = () =>
    api.get("/procurement/repeat-orders").then((r) => setData(r.data)).catch(() => setData(null));

  useEffect(() => { load(); }, [refreshKey]);

  if (!data || !data.orders.length) return null;
  const pending = data.orders.filter((o) => o.status === "PENDING_APPROVAL").length;

  const decide = async (order, decision) => {
    let notes = "";
    if (decision === "REJECTED") {
      notes = rejectNote.trim();
      if (notes.length < 5) return;
    } else {
      const ok = await dialog.confirm(
        `Approve repeat order ${order.job_number} for ${formatRs(order.total)}? The manage assistant can then generate the purchase order.`,
        { title: "Approve repeat order?", tone: "success", confirmText: "Approve" }
      );
      if (!ok) return;
    }
    setBusy(order.job_id);
    try {
      await api.post(`/procurement/repeat-orders/${order.job_id}/decision`, { decision, notes });
      setRejectFor(null);
      setRejectNote("");
      await load();
      onChanged?.();
    } catch (err) {
      dialog.alert(err.response?.data?.message || "Could not save the decision.");
    } finally {
      setBusy(null);
    }
  };

  const downloadReport = async (order) => {
    setBusy(`report-${order.job_id}`);
    try {
      const res = await api.get(`/procurement/repeat-orders/${order.job_id}/report`, { responseType: "blob" });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `Repeat-Committee-Report-${order.job_number}.xlsx`.replace(/[\/]+/g, "-");
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch {
      dialog.alert("Could not download the committee report.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="ro-board">
      <div className="ro-board-head">
        <span className="ro-head-icon"><Repeat size={16} /></span>
        <h3>Repeat orders</h3>
        {pending > 0 && <span className="ro-count">{pending} waiting</span>}
      </div>
      {data.orders.map((o) => {
        const st = STATUS[o.status] || STATUS.PENDING_APPROVAL;
        const expanded = openId === o.job_id;
        return (
          <div key={o.job_id} className={`ro-order ro-${st.cls}`}>
            <button type="button" className="ro-order-head" onClick={() => setOpenId(expanded ? null : o.job_id)}>
              {expanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
              <span className="ro-order-main">
                <strong>{o.job_number}</strong>
                <small>{o.lines.map((l) => l.itemName).join(", ")}</small>
              </span>
              <b>{formatRs(o.total)}</b>
              <span className={`ro-status ro-status-${st.cls}`}><st.Icon size={13} /> {st.label}</span>
            </button>
            {expanded && (
              <div className="ro-order-body">
                <div className="ro-reason"><span>Reason</span><p>{o.reason}</p></div>
                <table className="ro-table">
                  <thead>
                    <tr><th>Item</th><th>Supplier</th><th>Repeating</th><th className="num">Before</th><th className="num">Now</th><th className="num">Qty</th><th className="num">Total</th></tr>
                  </thead>
                  <tbody>
                    {o.lines.map((l) => (
                      <tr key={l.requestItemId}>
                        <td>{l.itemName}</td>
                        <td>{l.supplierName}</td>
                        <td>{l.sourcePoNumber} · {fmtDate(l.sourcePoDate)}</td>
                        <td className="num">{formatRs(l.previousUnitPrice)}</td>
                        <td className={`num ${l.unitPrice > l.previousUnitPrice ? "ro-up" : l.unitPrice < l.previousUnitPrice ? "ro-down" : ""}`}>{formatRs(l.unitPrice)}</td>
                        <td className="num">{l.quantity}</td>
                        <td className="num">{formatRs(l.totalPrice)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="ro-meta">
                  Created by {o.requested_by} on {fmtDate(o.requested_at)} · Assistant: {o.clerk_name || "—"}
                  {o.approved_by && ` · ${o.status === "REJECTED" ? "Rejected" : "Approved"} by ${o.approved_by} on ${fmtDate(o.approved_at)}`}
                  {o.decision_notes && o.status === "REJECTED" && ` · “${o.decision_notes}”`}
                  {o.po_count > 0 && ` · PO generated`}
                </div>
                <div className="ro-actions">
                  <button type="button" className="ro-btn ro-btn-ghost" disabled={busy === `report-${o.job_id}`} onClick={() => downloadReport(o)}>
                    <FileSpreadsheet size={15} /> {busy === `report-${o.job_id}` ? "Downloading…" : "Committee report"}
                  </button>
                </div>
                {o.status === "PENDING_APPROVAL" && data.can_approve && rejectFor === o.job_id && (
                  <div className="ro-reject">
                    <textarea rows={2} autoFocus value={rejectNote} onChange={(e) => setRejectNote(e.target.value)}
                      placeholder="Why is this repeat order rejected? The items go back to the waiting list." />
                    <div className="ro-actions">
                      <button type="button" className="ro-btn ro-btn-ghost" onClick={() => { setRejectFor(null); setRejectNote(""); }}>Cancel</button>
                      <button type="button" className="ro-btn ro-btn-danger" disabled={busy === o.job_id || rejectNote.trim().length < 5} onClick={() => decide(o, "REJECTED")}>Confirm reject</button>
                    </div>
                  </div>
                )}
                {o.status === "PENDING_APPROVAL" && data.can_approve && rejectFor !== o.job_id && (
                  <div className="ro-actions">
                    <button type="button" className="ro-btn ro-btn-danger" disabled={busy === o.job_id} onClick={() => { setRejectFor(o.job_id); setRejectNote(""); }}>Reject</button>
                    <button type="button" className="ro-btn ro-btn-success" disabled={busy === o.job_id} onClick={() => decide(o, "APPROVED")}>Approve</button>
                  </div>
                )}
                {o.status === "PENDING_APPROVAL" && !data.can_approve && (
                  <p className="ro-note">Waiting for someone with the “Approve Repeat Orders” permission.</p>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
