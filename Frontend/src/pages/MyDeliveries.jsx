import { useState, useEffect, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Truck, Loader2, Building2, PackageCheck, PackageOpen, CalendarClock, MapPin,
  FileText, Inbox, CheckCircle2, X, Ban, ClipboardCheck,
} from "lucide-react";
import api from "../api/client";
import Alert from "../components/Alert";
import "./TecEvaluation.css";
import "./ProcurementOrderDelivery.css";
import "./MyDeliveries.css";

const fmtDate = (v) =>
  v ? new Date(v).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "—";

const today = () => new Date().toISOString().slice(0, 10);

const STATE = {
  PENDING: { label: "Waiting for goods", cls: "amber" },
  PARTIAL: { label: "Part received", cls: "blue" },
  COMPLETE: { label: "All received", cls: "green" },
  CLOSED: { label: "Order closed", cls: "red" },
};

const saveBlob = (data, filename) => {
  const url = window.URL.createObjectURL(new Blob([data], { type: "text/html" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(url);
};

function ReceiveForm({ line, user, onCancel, onSaved }) {
  const open = line.items.filter((i) => i.outstanding > 0);
  const [rows, setRows] = useState(() =>
    Object.fromEntries(open.map((i) => [i.index, { accepted: "", rejected: "", rejectReason: "" }]))
  );
  const [receiptDate, setReceiptDate] = useState(today());
  const [receivedByName, setReceivedByName] = useState(user?.name || user?.full_name || "");
  const [supplierReference, setSupplierReference] = useState("");
  const [remarks, setRemarks] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const set = (index, key, value) => setRows((prev) => ({ ...prev, [index]: { ...prev[index], [key]: value } }));
  const fillAll = () =>
    setRows(Object.fromEntries(open.map((i) => [i.index, { accepted: String(i.outstanding), rejected: "", rejectReason: "" }])));

  const submit = async () => {
    setError("");
    const items = open
      .map((i) => ({
        index: i.index,
        accepted: Number(rows[i.index].accepted || 0),
        rejected: Number(rows[i.index].rejected || 0),
        rejectReason: rows[i.index].rejectReason,
      }))
      .filter((r) => r.accepted > 0 || r.rejected > 0);
    if (items.length === 0) {
      setError("Enter the quantity you received for at least one item");
      return;
    }
    setSaving(true);
    try {
      const res = await api.post(`/deliveries/lines/${line.token}/receipts`, {
        receiptDate, receivedByName, supplierReference, remarks, items,
      });
      onSaved(res.data.data);
    } catch (err) {
      setError(err.response?.data?.message || "Failed to record the delivery");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="myd-form">
      <div className="myd-form-head">
        <h3><ClipboardCheck size={17} /> Record what arrived</h3>
        <button type="button" className="myd-x" onClick={onCancel} aria-label="Cancel"><X size={16} /></button>
      </div>
      <p className="myd-form-help">
        Count what the supplier handed over today. Enter good items as accepted. Anything damaged or wrong goes
        under rejected with a reason, and stays open so the supplier can replace it.
      </p>

      <div className="myd-table-wrap">
        <table className="myd-table">
          <thead>
            <tr>
              <th>Item</th>
              <th className="num">Still due</th>
              <th className="num">Accepted</th>
              <th className="num">Rejected</th>
            </tr>
          </thead>
          <tbody>
            {open.map((i) => {
              const r = rows[i.index];
              const rejected = Number(r.rejected || 0) > 0;
              return (
                <tr key={i.index}>
                  <td>
                    <div className="myd-item-name">{i.itemName}</div>
                    <div className="tev-muted">{i.requestNo} · {i.accepted} of {i.ordered} received so far</div>
                    {rejected && (
                      <input
                        className="myd-input myd-reason"
                        value={r.rejectReason}
                        onChange={(e) => set(i.index, "rejectReason", e.target.value)}
                        placeholder="Why rejected? e.g. cracked screen, wrong model"
                      />
                    )}
                  </td>
                  <td className="num"><strong>{i.outstanding}</strong></td>
                  <td className="num">
                    <input
                      className="myd-input myd-qty"
                      type="number" min="0" max={i.outstanding} inputMode="numeric"
                      value={r.accepted}
                      onChange={(e) => set(i.index, "accepted", e.target.value)}
                      aria-label={`${i.itemName} accepted`}
                    />
                  </td>
                  <td className="num">
                    <input
                      className="myd-input myd-qty rej"
                      type="number" min="0" inputMode="numeric"
                      value={r.rejected}
                      onChange={(e) => set(i.index, "rejected", e.target.value)}
                      aria-label={`${i.itemName} rejected`}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <button type="button" className="myd-link" onClick={fillAll}>Everything due arrived in good condition</button>

      <div className="myd-fields">
        <label>
          <span>Date received</span>
          <input className="myd-input" type="date" max={today()} value={receiptDate} onChange={(e) => setReceiptDate(e.target.value)} />
        </label>
        <label>
          <span>Received by</span>
          <input className="myd-input" value={receivedByName} onChange={(e) => setReceivedByName(e.target.value)} />
        </label>
        <label>
          <span>Supplier's delivery note or invoice no. <em>(optional)</em></span>
          <input className="myd-input" value={supplierReference} onChange={(e) => setSupplierReference(e.target.value)} />
        </label>
        <label className="wide">
          <span>Remarks <em>(optional)</em></span>
          <textarea className="myd-input" rows={2} value={remarks} onChange={(e) => setRemarks(e.target.value)} />
        </label>
      </div>

      {error && <Alert type="error">{error}</Alert>}

      <div className="pod-actions">
        <button type="button" className="tev-btn tev-btn-success" onClick={submit} disabled={saving}>
          {saving ? <Loader2 size={15} className="tev-spin" /> : <CheckCircle2 size={15} />} Record delivery
        </button>
        <button type="button" className="tev-btn tev-btn-outline" onClick={onCancel}>Cancel</button>
      </div>
    </div>
  );
}

export default function MyDeliveries({ user }) {
  const [params, setParams] = useSearchParams();
  const [lines, setLines] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [tab, setTab] = useState("open");
  const [active, setActive] = useState(params.get("line"));
  const [busy, setBusy] = useState(null);

  const load = async () => {
    try {
      const res = await api.get("/deliveries/mine");
      setLines(res.data.data || []);
    } catch (err) {
      setError(err.response?.data?.message || "Failed to load your deliveries");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const groups = useMemo(() => ({
    open: lines.filter((l) => ["PENDING", "PARTIAL"].includes(l.status) && !l.shortClosed),
    done: lines.filter((l) => !(["PENDING", "PARTIAL"].includes(l.status) && !l.shortClosed)),
  }), [lines]);

  const shown = groups[tab];

  const openForm = (token) => {
    setActive(token);
    setSuccess("");
    setParams(token ? { line: token } : {}, { replace: true });
  };

  const onSaved = async (result) => {
    setSuccess(
      result.lineComplete
        ? `Delivery recorded (${result.noteNumber}). Everything for you on this order has now arrived.`
        : `Delivery recorded (${result.noteNumber}). The rest stays open until it arrives.`
    );
    openForm(null);
    await load();
    window.dispatchEvent(new Event("deliveries:changed"));
  };

  const downloadNote = async (rc) => {
    setBusy(rc.id);
    try {
      const res = await api.get(`/deliveries/notes/${rc.noteId}/download`, { responseType: "blob" });
      saveBlob(res.data, `Delivery-Note-${rc.noteNumber}.html`);
    } catch {
      setError("Failed to download the delivery note");
    } finally {
      setBusy(null);
    }
  };

  if (loading) {
    return <div className="tev-page"><div className="tev-loading"><Loader2 size={18} className="tev-spin" /> Loading deliveries…</div></div>;
  }

  return (
    <div className="tev-page">
      <div className="tev-hero">
        <div className="tev-hero-icon"><Truck size={26} /></div>
        <div className="tev-hero-main">
          <h1>My deliveries</h1>
          <p>Record goods as suppliers bring them. If only part arrives, record that part now and the rest when it comes.</p>
        </div>
      </div>

      {error && <Alert type="error">{error}</Alert>}
      {success && <Alert type="success">{success}</Alert>}

      <div className="tev-tabs">
        <button type="button" className={`tev-tab ${tab === "open" ? "active" : ""}`} onClick={() => setTab("open")}>
          <PackageOpen size={15} /> To receive <span className="tev-tab-count">{groups.open.length}</span>
        </button>
        <button type="button" className={`tev-tab ${tab === "done" ? "active" : ""}`} onClick={() => setTab("done")}>
          <PackageCheck size={15} /> Finished <span className="tev-tab-count">{groups.done.length}</span>
        </button>
      </div>

      {shown.length === 0 ? (
        <div className="tev-card">
          <div className="tev-empty">
            <Inbox size={34} color="var(--s)" />
            <strong>{tab === "open" ? "Nothing to receive right now" : "No finished deliveries yet"}</strong>
            <span>
              {tab === "open"
                ? "When Supply Branch places an order for your request, it appears here so you can record what arrives."
                : "Orders move here once everything for you has arrived or the order is closed."}
            </span>
          </div>
        </div>
      ) : (
        shown.map((l) => {
          const st = l.shortClosed && l.status !== "COMPLETE" ? STATE.CLOSED : STATE[l.status] || STATE.PENDING;
          const ordered = l.items.reduce((s, i) => s + i.ordered, 0);
          const got = l.items.reduce((s, i) => s + Math.min(i.accepted, i.ordered), 0);
          const pct = ordered ? Math.round((got / ordered) * 100) : 0;
          const canRecord = ["PENDING", "PARTIAL"].includes(l.status) && !l.shortClosed;
          const isActive = active === l.token && canRecord;

          return (
            <div className={`tev-card myd-card ${isActive ? "is-active" : ""}`} key={l.token}>
              <div className="tev-card-head">
                <div>
                  <h2 className="tev-card-title"><Building2 size={18} /> {l.supplierName}</h2>
                  <p className="tev-card-sub">{l.poNumber} · {l.items.length} item{l.items.length !== 1 ? "s" : ""} for you</p>
                </div>
                <span className={`tev-pill ${st.cls}`}>{st.label}</span>
              </div>

              <div className="tev-card-body myd-body">
                <div className="myd-summary">
                  <div className="myd-ring" style={{ "--pct": pct }}>
                    <span>{pct}%</span>
                  </div>
                  <div className="myd-summary-text">
                    <strong>{got} of {ordered}</strong> units received
                    <div className="myd-facts">
                      <span><CalendarClock size={12} /> Due {fmtDate(l.deliveryDeadline)}</span>
                      <span><MapPin size={12} /> {l.deliveryLocation || "—"}</span>
                    </div>
                  </div>
                  {canRecord && !isActive && (
                    <button type="button" className="tev-btn tev-btn-primary myd-cta" onClick={() => openForm(l.token)}>
                      <ClipboardCheck size={15} /> Record delivery
                    </button>
                  )}
                </div>

                {l.shortClosed && l.status !== "COMPLETE" && (
                  <div className="pod-closed-note" style={{ margin: 0 }}>
                    <Ban size={16} />
                    <div><strong>Supply Branch closed this order.</strong> {l.shortCloseReason} Anything not delivered will not come under this order.</div>
                  </div>
                )}

                {isActive ? (
                  <ReceiveForm line={l} user={user} onCancel={() => openForm(null)} onSaved={onSaved} />
                ) : (
                  <div className="pod-meters myd-meters">
                    {l.items.map((i) => {
                      const p = i.ordered ? Math.min(100, Math.round((i.accepted / i.ordered) * 100)) : 0;
                      return (
                        <div className="pod-meter" key={i.index}>
                          <div className="pod-meter-top">
                            <span className="pod-meter-name">{i.itemName} <span className="tev-muted">({i.requestNo})</span></span>
                            <span className="pod-meter-qty">{i.accepted} / {i.ordered}</span>
                          </div>
                          <div className="pod-meter-bar"><span className={p >= 100 ? "full" : ""} style={{ width: `${p}%` }} /></div>
                          {i.rejected > 0 && <div className="pod-meter-rej">{i.rejected} rejected so far</div>}
                        </div>
                      );
                    })}
                  </div>
                )}

                {l.receipts.length > 0 && (
                  <div className="myd-history">
                    <div className="myd-history-title">What you've recorded</div>
                    {l.receipts.map((rc) => (
                      <div className="myd-history-row" key={rc.id}>
                        <span className="myd-history-date">{fmtDate(rc.receiptDate)}</span>
                        <span className="myd-history-items">
                          {rc.items.map((i) => `${i.itemName} ${i.accepted}${Number(i.rejected) ? ` (+${i.rejected} rejected)` : ""}`).join(", ")}
                        </span>
                        {rc.noteId && (
                          <button type="button" className="tev-btn tev-btn-sm tev-btn-outline" onClick={() => downloadNote(rc)} disabled={busy === rc.id}>
                            {busy === rc.id ? <Loader2 size={13} className="tev-spin" /> : <FileText size={13} />} {rc.noteNumber}
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}
