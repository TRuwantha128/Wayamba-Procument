import { useEffect, useState } from "react";
import {
  Truck, Plus, Trash2, Loader2, Printer, Pencil, Ban, CheckCircle2, Undo2, CalendarDays, Clock, User, Phone, Contact, X,
} from "lucide-react";
import api from "../api/client";
import Alert from "./Alert";
import { universityLogo as logo } from "../assets";
import { PERM, hasPerm } from "../utils/permissions";
import "./GatePass.css";

const sessionUser = () => {
  try { return JSON.parse(sessionStorage.getItem("user") || "null"); } catch { return null; }
};
export const canApproveGatePass = () => hasPerm(sessionUser(), PERM.GATE_PASS_APPROVE);
export const canCreateGatePass = () => canApproveGatePass() || hasPerm(sessionUser(), PERM.GATE_PASS_CREATE);

export const STATE_LABEL = {
  PENDING: { label: "Waiting for approval", tone: "amber" },
  CONFIRMED: { label: "Approved", tone: "green" },
  RETURNED: { label: "Sent back", tone: "red" },
  CANCELLED: { label: "Cancelled", tone: "gray" },
  EXPIRED: { label: "Expired", tone: "gray" },
};

const fmt = (iso) =>
  iso ? new Date(`${String(iso).slice(0, 10)}T00:00:00`).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "—";
const when = (ts) =>
  ts ? new Date(ts).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "";
const todayISO = () => new Date().toLocaleDateString("en-CA");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const EMPTY_VEHICLE = { vehicle_number: "", vehicle_type: "", driver_name: "", driver_nic: "", driver_mobile: "" };

export async function printGatePass(pass) {
  const win = window.open("", "_blank", "width=900,height=1000");
  if (!win) return;
  let qr = "";
  try {
    const res = await api.get(`/gate-passes/${pass.id}/qr.svg`, { responseType: "text" });
    qr = typeof res.data === "string" ? res.data : "";
  } catch {
    qr = "";
  }
  const rows = pass.vehicles
    .map((v, i) => `<tr><td>${i + 1}</td><td><b>${esc(v.vehicle_number)}</b>${v.vehicle_type ? `<br><small>${esc(v.vehicle_type)}</small>` : ""}</td><td>${esc(v.driver_name)}</td><td>${esc(v.driver_nic || "")}</td><td>${esc(v.driver_mobile || "")}</td></tr>`)
    .join("");
  win.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Gate Pass ${esc(pass.pass_number)}</title>
<style>
  * { box-sizing: border-box; }
  body { font-family: "Segoe UI", Arial, sans-serif; color: #111; margin: 0; padding: 18mm 16mm; }
  .head { display: flex; align-items: center; gap: 14px; border-bottom: 3px double #b8862b; padding-bottom: 10px; }
  .head img { width: 58px; height: 58px; border-radius: 50%; }
  .head h1 { margin: 0; font: 700 19px Georgia, serif; color: #14213d; }
  .head p { margin: 2px 0 0; color: #b8862b; font-weight: 600; }
  .title { display: flex; justify-content: space-between; align-items: flex-start; margin: 18px 0 8px; gap: 16px; }
  .title h2 { margin: 0; font-size: 26px; letter-spacing: 1px; }
  .code { margin-top: 6px; font-size: 15px; }
  .code b { font-size: 20px; letter-spacing: 3px; }
  .qr svg { width: 160px; height: 160px; }
  table.facts { border-collapse: collapse; margin: 8px 0 16px; font-size: 14px; }
  table.facts td { padding: 4px 16px 4px 0; vertical-align: top; }
  table.facts td:first-child { color: #555; }
  table.v { width: 100%; border-collapse: collapse; font-size: 14px; }
  table.v th, table.v td { border: 1px solid #999; padding: 6px 8px; text-align: left; }
  table.v th { background: #f1f1f1; }
  .sign { display: flex; justify-content: space-between; margin-top: 48px; font-size: 13px; }
  .sign div { border-top: 1px dotted #333; padding-top: 4px; width: 30%; text-align: center; }
  .foot { margin-top: 18px; font-size: 12px; color: #555; }
</style></head><body>
<div class="head"><img src="${logo}" alt=""><div><h1>Wayamba University of Sri Lanka</h1><p>Supplier Delivery Gate Pass</p></div></div>
<div class="title"><div><h2>${esc(pass.pass_number)}</h2>
<div class="code">Gate code: <b>${esc(pass.verify_code || "")}</b></div></div><div class="qr">${qr}</div></div>
<table class="facts">
<tr><td>Supplier</td><td><b>${esc(pass.supplier_name)}</b></td></tr>
<tr><td>Purchase order</td><td>${esc(pass.po_number)} (${esc(pass.job_number)})</td></tr>
<tr><td>Delivery date</td><td><b>${fmt(pass.delivery_date)}</b>${pass.time_window ? `, ${esc(pass.time_window)}` : ""}</td></tr>
<tr><td>Valid until</td><td>${fmt(pass.valid_until)}</td></tr>
<tr><td>Deliver to</td><td>${esc(pass.delivery_location || "—")}</td></tr>
${pass.notes ? `<tr><td>Notes</td><td>${esc(pass.notes)}</td></tr>` : ""}
</table>
<table class="v"><thead><tr><th>#</th><th>Vehicle</th><th>Driver</th><th>NIC</th><th>Mobile</th></tr></thead><tbody>${rows}</tbody></table>
<div class="sign"><div>Issued by (Supply Branch)</div><div>Security officer (entry)</div><div>Security officer (exit)</div></div>
<p class="foot">Show this pass at the main gate. Only the vehicles listed may enter, and only until the date above.</p>
</body></html>`);
  win.document.close();
  win.onload = () => { win.focus(); win.print(); };
}

export function GatePassForm({ po, pass, onSaved, onCancel, defaultDate }) {
  const [form, setForm] = useState(() => ({
    delivery_date: pass?.delivery_date || defaultDate || "",
    valid_until: pass?.valid_until || "",
    time_window: pass?.time_window || "",
    notes: pass?.notes || "",
  }));
  const [vehicles, setVehicles] = useState(() =>
    pass?.vehicles?.length
      ? pass.vehicles.map((v) => ({
          vehicle_number: v.vehicle_number || "", vehicle_type: v.vehicle_type || "", driver_name: v.driver_name || "",
          driver_nic: v.driver_nic || "", driver_mobile: v.driver_mobile || "",
        }))
      : [{ ...EMPTY_VEHICLE }],
  );
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const setV = (i, k, val) => setVehicles((prev) => prev.map((v, j) => (j === i ? { ...v, [k]: val } : v)));

  const save = async (e) => {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      const body = { ...form, valid_until: form.valid_until || form.delivery_date, vehicles };
      const res = pass
        ? await api.put(`/gate-passes/${pass.id}`, body)
        : await api.post("/gate-passes", { ...body, po_id: po.poId });
      onSaved(res.data, !pass);
    } catch (err) {
      setError(err.response?.data?.message || "The gate pass could not be saved.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="gp-form" onSubmit={save}>
      <div className="gp-form-head">
        <strong>{pass ? `Change ${pass.pass_number}` : "New gate pass"}</strong>
        <button type="button" className="gp-icon" onClick={onCancel} aria-label="Close"><X size={16} /></button>
      </div>
      {error && <Alert type="error">{error}</Alert>}
      <div className="gp-grid">
        <label>
          Delivery date *
          <input type="date" min={todayISO()} value={form.delivery_date} onChange={(e) => setForm({ ...form, delivery_date: e.target.value })} required />
        </label>
        <label>
          Pass valid until
          <input type="date" min={form.delivery_date || todayISO()} value={form.valid_until} onChange={(e) => setForm({ ...form, valid_until: e.target.value })} />
          <small>Leave empty to end on the delivery date</small>
        </label>
        <label>
          Time
          <input value={form.time_window} onChange={(e) => setForm({ ...form, time_window: e.target.value })} placeholder="e.g. 8.30 am - 12.00 noon" />
        </label>
        <label className="gp-wide">
          Notes for security and the supplier
          <input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="e.g. Unload at the CMIS lab, building B" />
        </label>
      </div>

      <div className="gp-vehicles-head">
        <strong>Vehicles and drivers</strong>
        <button type="button" className="gp-btn ghost" onClick={() => setVehicles([...vehicles, { ...EMPTY_VEHICLE }])} disabled={vehicles.length >= 20}>
          <Plus size={14} /> Add vehicle
        </button>
      </div>
      <div className="gp-vehicle-list">
        {vehicles.map((v, i) => (
          <div className="gp-vehicle" key={i}>
            <span className="gp-vehicle-no">{i + 1}</span>
            <label>Vehicle number *<input value={v.vehicle_number} onChange={(e) => setV(i, "vehicle_number", e.target.value)} placeholder="WP CAB-1234" required /></label>
            <label>Type<input value={v.vehicle_type} onChange={(e) => setV(i, "vehicle_type", e.target.value)} placeholder="Lorry, van, three-wheeler" /></label>
            <label>Driver name *<input value={v.driver_name} onChange={(e) => setV(i, "driver_name", e.target.value)} required /></label>
            <label>Driver NIC<input value={v.driver_nic} onChange={(e) => setV(i, "driver_nic", e.target.value)} placeholder="901234567V or 12 digits" /></label>
            <label>Driver mobile<input value={v.driver_mobile} onChange={(e) => setV(i, "driver_mobile", e.target.value)} placeholder="07X XXX XXXX" /></label>
            <button type="button" className="gp-icon" aria-label={`Remove vehicle ${i + 1}`} disabled={vehicles.length === 1} onClick={() => setVehicles(vehicles.filter((_, j) => j !== i))}>
              <Trash2 size={15} />
            </button>
          </div>
        ))}
      </div>

      <div className="gp-form-actions">
        <button type="button" className="gp-btn ghost" onClick={onCancel} disabled={saving}>Cancel</button>
        <button type="submit" className="gp-btn primary" disabled={saving}>
          {saving ? <Loader2 size={15} className="gp-spin" /> : <Truck size={15} />} {pass ? "Save changes" : "Create gate pass"}
        </button>
      </div>
    </form>
  );
}

export function GatePassCard({ pass, actions, showPo = false }) {
  const st = STATE_LABEL[pass.state] || { label: pass.state, tone: "gray" };
  return (
    <article className={`gp-card st-${pass.state}`}>
      <header className="gp-card-head">
        <div>
          <strong className="gp-number">{pass.pass_number}</strong>
          {showPo && <span className="gp-sub">{pass.supplier_name}, {pass.po_number}</span>}
        </div>
        <span className={`gp-chip ${st.tone}`}>{st.label}</span>
      </header>
      <div className="gp-facts">
        <span><CalendarDays size={14} /> {fmt(pass.delivery_date)}{pass.valid_until !== pass.delivery_date ? ` to ${fmt(pass.valid_until)}` : ""}</span>
        {pass.time_window && <span><Clock size={14} /> {pass.time_window}</span>}
        {pass.verify_code && pass.state === "CONFIRMED" && <span className="gp-code">Gate code <b>{pass.verify_code}</b></span>}
      </div>
      <ul className="gp-vlist">
        {pass.vehicles.map((v) => (
          <li key={v.id}>
            <span className="gp-plate">{v.vehicle_number}</span>
            <span><User size={13} /> {v.driver_name}</span>
            {v.driver_nic && <span><Contact size={13} /> {v.driver_nic}</span>}
            {v.driver_mobile && <span><Phone size={13} /> {v.driver_mobile}</span>}
            {v.vehicle_type && <span className="gp-muted">{v.vehicle_type}</span>}
          </li>
        ))}
      </ul>
      {pass.notes && <p className="gp-notes">{pass.notes}</p>}
      {pass.state === "RETURNED" && pass.return_reason && (
        <div className="gp-returned"><Undo2 size={14} /> Sent back by {pass.returned_by_name || "supply branch"}: {pass.return_reason}</div>
      )}
      {pass.state === "CANCELLED" && pass.cancel_reason && <div className="gp-cancelled">Cancelled: {pass.cancel_reason}</div>}
      <footer className="gp-card-foot">
        <span className="gp-muted">
          Created by {pass.created_by_name || "—"} {when(pass.created_at)}
          {pass.confirmed_at && pass.status !== "PENDING" && pass.confirmed_by_name ? `, approved by ${pass.confirmed_by_name}` : ""}
        </span>
        {actions && <div className="gp-actions">{actions}</div>}
      </footer>
    </article>
  );
}

function ReasonBox({ label, button, onSubmit, onClose, busy }) {
  const [reason, setReason] = useState("");
  return (
    <div className="gp-reason">
      <label>{label}<textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} autoFocus /></label>
      <div className="gp-form-actions">
        <button type="button" className="gp-btn ghost" onClick={onClose} disabled={busy}>Back</button>
        <button type="button" className="gp-btn danger" disabled={busy || !reason.trim()} onClick={() => onSubmit(reason.trim())}>
          {busy && <Loader2 size={14} className="gp-spin" />} {button}
        </button>
      </div>
    </div>
  );
}

// Gate passes of one purchase order (Procurement Orders → Delivery page).
export function GatePassSection({ po, finished }) {
  const allowed = canCreateGatePass();
  const approver = canApproveGatePass();
  const [passes, setPasses] = useState(null);
  const [editing, setEditing] = useState(null);
  const [cancelling, setCancelling] = useState(null);
  const [returning, setReturning] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  const load = () =>
    api.get(`/gate-passes/po/${po.poId}`).then((r) => setPasses(r.data)).catch((err) => {
      setPasses([]);
      setMsg({ type: "error", text: err.response?.data?.message || "Could not load gate passes." });
    });

  useEffect(() => { if (allowed) load(); }, [po.poId]);

  const decide = async (pass, path, body, text) => {
    setBusy(true);
    setMsg(null);
    try {
      await api.post(`/gate-passes/${pass.id}/${path}`, body);
      setMsg({ type: "success", text });
      setReturning(null);
      await load();
    } catch (err) {
      setMsg({ type: "error", text: err.response?.data?.message || "Something went wrong." });
    } finally {
      setBusy(false);
    }
  };

  const cancel = async (pass, reason) => {
    setBusy(true);
    try {
      await api.post(`/gate-passes/${pass.id}/cancel`, { reason });
      setMsg({ type: "success", text: `${pass.pass_number} cancelled.` });
      setCancelling(null);
      await load();
    } catch (err) {
      setMsg({ type: "error", text: err.response?.data?.message || "Could not cancel the gate pass." });
    } finally {
      setBusy(false);
    }
  };

  if (!allowed) return null;

  return (
    <section className="pod-section gp-section">
      <div className="pod-section-head">
        <h3><Truck size={16} /> Gate passes</h3>
        {!finished && !po.shortClosed && editing === null && (
          <button type="button" className="tev-btn tev-btn-sm tev-btn-primary" onClick={() => { setEditing("new"); setMsg(null); }}>
            <Plus size={13} /> New gate pass
          </button>
        )}
      </div>
      {msg && <Alert type={msg.type}>{msg.text}</Alert>}
      {editing !== null && (
        <GatePassForm
          po={po}
          pass={editing === "new" ? null : editing}
          onCancel={() => setEditing(null)}
          onSaved={(saved, created) => {
            setEditing(null);
            setMsg({
              type: "success",
              text: saved.status === "CONFIRMED"
                ? `${saved.pass_number} ${created ? "created and approved" : "saved and approved"}. The supplier can see it now.`
                : `${saved.pass_number} ${created ? "created" : "saved"}. It will be sent to the supplier after it is approved.`,
            });
            load();
          }}
        />
      )}
      {passes === null ? (
        <p className="cmt-hint" style={{ margin: 0 }}><Loader2 size={13} className="gp-spin" /> Loading…</p>
      ) : passes.length === 0 ? (
        editing === null && (
          <p className="cmt-hint" style={{ margin: 0 }}>
            No gate pass yet. Create one with the delivery date and the supplier's vehicles. After it is approved, the supplier gets the QR code.
          </p>
        )
      ) : (
        <div className="gp-list">
          {passes.map((p) => (
            <div key={p.id}>
              <GatePassCard
                pass={p}
                actions={
                  <>
                    {approver && p.state === "PENDING" && (
                      <>
                        <button type="button" className="gp-btn primary" disabled={busy}
                          onClick={() => decide(p, "confirm", {}, `${p.pass_number} approved. ${p.supplier_name} can now see the QR code.`)}>
                          <CheckCircle2 size={14} /> Approve
                        </button>
                        <button type="button" className="gp-btn ghost" disabled={busy} onClick={() => setReturning(p.id)}>
                          <Undo2 size={14} /> Send back
                        </button>
                      </>
                    )}
                    {p.state === "CONFIRMED" && (
                      <button type="button" className="gp-btn ghost" onClick={() => printGatePass(p)}><Printer size={14} /> Print</button>
                    )}
                    {!["CANCELLED", "EXPIRED"].includes(p.state) && (
                      <>
                        <button type="button" className="gp-btn ghost" onClick={() => { setEditing(p); setMsg(null); }}>
                          <Pencil size={14} /> {p.state === "RETURNED" ? "Fix and resend" : "Change"}
                        </button>
                        <button type="button" className="gp-btn ghost danger-text" onClick={() => setCancelling(p.id)}><Ban size={14} /> Cancel</button>
                      </>
                    )}
                  </>
                }
              />
              {cancelling === p.id && (
                <ReasonBox label="Why is this gate pass cancelled?" button="Cancel gate pass" busy={busy} onClose={() => setCancelling(null)} onSubmit={(r) => cancel(p, r)} />
              )}
              {returning === p.id && (
                <ReasonBox label="What needs to change?" button="Send back" busy={busy} onClose={() => setReturning(null)}
                  onSubmit={(r) => decide(p, "send-back", { reason: r }, `${p.pass_number} sent back.`)} />
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

// Supply branch: confirm or send back gate passes.
export function GatePassesPanel() {
  const [filter, setFilter] = useState("PENDING");
  const [passes, setPasses] = useState(null);
  const [busy, setBusy] = useState(null);
  const [returning, setReturning] = useState(null);
  const [msg, setMsg] = useState(null);

  const load = (f = filter) =>
    api.get(`/gate-passes${f ? `?status=${f}` : ""}`).then((r) => setPasses(r.data)).catch((err) => {
      setPasses([]);
      setMsg({ type: "error", text: err.response?.data?.message || "Could not load gate passes." });
    });

  useEffect(() => { setPasses(null); load(filter); }, [filter]);

  const act = async (pass, path, body, text) => {
    setBusy(pass.id);
    setMsg(null);
    try {
      await api.post(`/gate-passes/${pass.id}/${path}`, body);
      setMsg({ type: "success", text });
      setReturning(null);
      await load();
    } catch (err) {
      setMsg({ type: "error", text: err.response?.data?.message || "Something went wrong." });
    } finally {
      setBusy(null);
    }
  };

  const filters = [["PENDING", "Waiting for you"], ["CONFIRMED", "Approved"], ["RETURNED", "Sent back"], ["CANCELLED", "Cancelled"], ["", "All"]];

  return (
    <div className="md-wrap gp-panel">
      <div className="md-head">
        <div className="md-title">
          <div className="md-title-icon"><Truck size={22} /></div>
          <div>
            <h2>Gate Passes</h2>
            <p>Approve delivery gate passes before suppliers receive the QR code</p>
          </div>
        </div>
      </div>
      {msg && <Alert type={msg.type}>{msg.text}</Alert>}
      <div className="md-card">
        <div className="md-toolbar">
          <div className="md-chips">
            {filters.map(([k, l]) => (
              <button key={k || "all"} type="button" className={`md-chip ${filter === k ? "active" : ""}`} onClick={() => setFilter(k)}>{l}</button>
            ))}
          </div>
        </div>
        <div className="gp-panel-body">
          {passes === null ? (
            <div className="md-empty"><Loader2 size={20} className="md-spin" /> Loading…</div>
          ) : passes.length === 0 ? (
            <div className="md-empty">
              <Truck size={28} color="var(--gray-400)" />
              <strong>{filter === "PENDING" ? "Nothing waiting for approval" : "No gate passes"}</strong>
            </div>
          ) : (
            <div className="gp-list">
              {passes.map((p) => (
                <div key={p.id}>
                  <GatePassCard
                    pass={p}
                    showPo
                    actions={
                      <>
                        {p.state === "CONFIRMED" && (
                          <button type="button" className="gp-btn ghost" onClick={() => printGatePass(p)}><Printer size={14} /> Print</button>
                        )}
                        {p.status === "PENDING" && (
                          <>
                            <button type="button" className="gp-btn ghost danger-text" onClick={() => setReturning(p.id)} disabled={busy === p.id}>
                              <Undo2 size={14} /> Send back
                            </button>
                            <button
                              type="button"
                              className="gp-btn primary"
                              disabled={busy === p.id}
                              onClick={() => act(p, "confirm", {}, `${p.pass_number} approved. ${p.supplier_name} can now see the QR code.`)}
                            >
                              {busy === p.id ? <Loader2 size={14} className="gp-spin" /> : <CheckCircle2 size={14} />} Approve
                            </button>
                          </>
                        )}
                      </>
                    }
                  />
                  {returning === p.id && (
                    <ReasonBox
                      label="What needs to change? (sent to the person who made it)"
                      button="Send back"
                      busy={busy === p.id}
                      onClose={() => setReturning(null)}
                      onSubmit={(reason) => act(p, "send-back", { reason }, `${p.pass_number} sent back.`)}
                    />
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
