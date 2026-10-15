import { useState, useEffect, useMemo } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  ArrowLeft, Truck, Loader2, Building2, Send, FileText, Receipt,
  CheckCircle2, PackageCheck, Clock, Inbox, CalendarClock, MapPin, AlertTriangle,
  Users, PackageOpen, Ban, XCircle, Mail,
} from "lucide-react";
import api from "../api/client";
import Alert from "../components/Alert";
import VoucherModal from "../components/VoucherModal";
import { GatePassSection } from "../components/GatePass";
import { dialog } from "../utils/dialog";
import "./TecEvaluation.css";
import "./Committee.css";
import "./ProcurementOrderDelivery.css";

const money = (v) =>
  `Rs. ${Number(v || 0).toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const fmtDate = (v) =>
  v ? new Date(v).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "—";

const initials = (name) =>
  (name || "?").split(" ").filter(Boolean).map((n) => n[0]).join("").toUpperCase().slice(0, 2);

const STATE = {
  NOT_SENT: { label: "Link not sent", cls: "gray" },
  AWAITING: { label: "Awaiting delivery", cls: "amber" },
  PARTIAL: { label: "Partly received", cls: "blue" },
  COMPLETE: { label: "Fully received", cls: "green" },
  CLOSED: { label: "Closed short", cls: "red" },
};

const LINE = {
  null: { label: "Not sent", cls: "gray" },
  PENDING: { label: "Waiting", cls: "amber" },
  PARTIAL: { label: "Part received", cls: "blue" },
  COMPLETE: { label: "All received", cls: "green" },
  CLOSED: { label: "Closed", cls: "red" },
};

const saveBlob = (data, type, filename) => {
  const url = window.URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(url);
};

function Meter({ item }) {
  const pct = item.ordered > 0 ? Math.min(100, Math.round((item.accepted / item.ordered) * 100)) : 0;
  return (
    <div className="pod-meter">
      <div className="pod-meter-top">
        <span className="pod-meter-name">{item.itemName}</span>
        <span className="pod-meter-qty">{item.accepted} / {item.ordered}</span>
      </div>
      <div className="pod-meter-bar"><span className={pct >= 100 ? "full" : ""} style={{ width: `${pct}%` }} /></div>
      {item.rejected > 0 && <div className="pod-meter-rej">{item.rejected} rejected, awaiting replacement</div>}
    </div>
  );
}

function Trail({ po }) {
  const total = po.requesters.length;
  const sent = po.requesters.filter((r) => r.lineStatus).length;
  const pct = po.progress.ordered > 0 ? Math.round((po.progress.accepted / po.progress.ordered) * 100) : 0;
  const done = po.deliveryState === "COMPLETE" || po.deliveryState === "CLOSED";
  const vouchers = po.vouchers.length;

  const steps = [
    { title: "Order raised", sub: po.poNumber, state: "done" },
    {
      title: "Links sent",
      sub: total === 0 ? "No requesters found" : `${sent} of ${total} requester${total !== 1 ? "s" : ""}`,
      state: total > 0 && sent === total ? "done" : "current",
    },
    {
      title: "Received",
      sub: po.deliveryState === "CLOSED" ? `Closed at ${pct}%` : `${pct}% of units`,
      state: done ? "done" : pct > 0 ? "current" : "",
    },
    {
      title: "Payment",
      sub: po.unbilledValue > 0 ? "Voucher needed" : vouchers ? `${vouchers} voucher${vouchers !== 1 ? "s" : ""}` : "—",
      state: done && po.unbilledValue <= 0 && vouchers > 0 ? "done" : vouchers || po.unbilledValue > 0 ? "current" : "",
    },
  ];

  return (
    <div className="tev-steps">
      {steps.map((s, i) => (
        <div key={s.title} className={`tev-step ${s.state}`}>
          <div className="tev-step-dot">{s.state === "done" ? <CheckCircle2 size={16} /> : i + 1}</div>
          <div>
            <div className="tev-step-title">{s.title}</div>
            <div className="tev-step-sub">{s.sub}</div>
          </div>
        </div>
      ))}
    </div>
  );
}

export default function ProcurementOrderDelivery() {
  const { jobId } = useParams();
  const navigate = useNavigate();

  const [pos, setPos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(null);
  const [closing, setClosing] = useState(null);
  const [closeReason, setCloseReason] = useState("");
  const [voucherPo, setVoucherPo] = useState(null);

  const load = async () => {
    try {
      const res = await api.get(`/committee-reports/jobs/${jobId}/pos-delivery-status`);
      setPos(res.data.data || []);
    } catch (err) {
      setError(err.response?.data?.message || "Failed to load the purchase orders");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [jobId]);

  const stats = useMemo(() => ({
    total: pos.length,
    notSent: pos.filter((p) => p.deliveryState === "NOT_SENT").length,
    awaiting: pos.filter((p) => p.deliveryState === "AWAITING").length,
    partial: pos.filter((p) => p.deliveryState === "PARTIAL").length,
    done: pos.filter((p) => p.deliveryState === "COMPLETE" || p.deliveryState === "CLOSED").length,
    value: pos.reduce((s, p) => s + Number(p.totalAmount || 0), 0),
  }), [pos]);

  const sendLink = async (po, requester = null) => {
    const targets = requester
      ? [requester]
      : po.requesters.filter((r) => !["COMPLETE", "CLOSED"].includes(r.lineStatus));
    const names = targets.map((r) => r.requesterName).join(", ");
    const resend = requester ? !!requester.lineStatus : targets.every((r) => r.lineStatus);
    const ok = await dialog.confirm(
      `${names} will get a notification to record the ${po.supplierName} delivery for ${po.poNumber}. They only see their own items and can record each part as it arrives.`,
      {
        title: resend ? "Send the reminder again?" : "Send the delivery link?",
        tone: "warning",
        confirmText: resend ? "Send again" : "Send link",
      }
    );
    if (!ok) return;

    const key = requester ? `link-${po.poId}-${requester.requesterId}` : `link-${po.poId}`;
    setBusy(key);
    setError("");
    try {
      const res = await api.post(
        `/committee-reports/pos/${po.poId}/send-delivery-link`,
        requester ? { requesterId: requester.requesterId } : {}
      );
      const sentTo = (res.data.data?.requestersSentTo || []).map((r) => r.name).join(", ");
      setSuccess(`Delivery link for ${po.poNumber} sent to ${sentTo}`);
      await load();
    } catch (err) {
      setError(err.response?.data?.message || "Failed to send the delivery link");
    } finally {
      setBusy(null);
    }
  };

  const onVoucherCreated = async (result) => {
    setVoucherPo(null);
    setSuccess(
      `Voucher ${result.voucherNumber} created for ${money(result.netPayable)}.` +
        (result.jobCompleted ? " Every order on this job is paid, so the job has moved to Completed." : "")
    );
    await load();
  };

  const closeOrder = async (po) => {
    if (!closeReason.trim()) {
      setError("Give a reason for closing the order");
      return;
    }
    setBusy(`close-${po.poId}`);
    setError("");
    try {
      const res = await api.post(`/committee-reports/pos/${po.poId}/close`, { reason: closeReason.trim() });
      const ready = res.data.data?.readyForVoucher;
      setSuccess(`${po.poNumber} closed${ready ? ". Create the payment voucher for the received items to finish it." : ""}`);
      setClosing(null);
      setCloseReason("");
      await load();
    } catch (err) {
      setError(err.response?.data?.message || "Failed to close the order");
    } finally {
      setBusy(null);
    }
  };

  const downloadNote = async (receipt) => {
    setBusy(`note-${receipt.id}`);
    setError("");
    try {
      const res = await api.get(`/committee-reports/delivery-notes/${receipt.noteId}/download`, { responseType: "blob" });
      saveBlob(res.data, "text/html", `Delivery-Note-${receipt.noteNumber}.html`);
    } catch {
      setError("Failed to download the delivery note");
    } finally {
      setBusy(null);
    }
  };

  const downloadVoucher = async (v) => {
    setBusy(`voucher-${v.id}`);
    setError("");
    try {
      const res = await api.get(`/committee-reports/payment-vouchers/${v.id}/download`, { responseType: "blob" });
      const excel = v.voucherType || String(res.headers?.["content-type"] || "").includes("spreadsheet");
      const safeNo = String(v.voucherNumber).replace(/\s+/g, "");
      saveBlob(
        res.data,
        excel ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" : "text/html",
        excel ? `Voucher-${safeNo}-${v.financialYear || ""}.xlsx` : `Payment-Voucher-${v.voucherNumber}.html`
      );
    } catch {
      setError("Failed to download the payment voucher");
    } finally {
      setBusy(null);
    }
  };

  const downloadPOs = async () => {
    setBusy("po");
    setError("");
    try {
      const res = await api.get(`/committee-reports/jobs/${jobId}/download-po`, { responseType: "blob" });
      saveBlob(
        res.data,
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        `Purchase-Orders-${jobId}.xlsx`
      );
    } catch (err) {
      setError(err.response?.data?.message || "Failed to download the purchase orders");
    } finally {
      setBusy(null);
    }
  };

  if (loading) {
    return <div className="tev-page"><div className="tev-loading"><Loader2 size={18} className="tev-spin" /> Loading orders…</div></div>;
  }

  return (
    <div className="tev-page">
      <button type="button" className="cmt-back" onClick={() => navigate("/procurement-orders")}>
        <ArrowLeft size={14} /> Procurement Orders
      </button>

      <div className="tev-hero">
        <div className="tev-hero-icon"><Truck size={26} /></div>
        <div className="tev-hero-main">
          <h1>Delivery &amp; documents</h1>
          <p>Send each requester their delivery link, follow what arrives from each supplier, and raise payment vouchers</p>
          <div className="tev-hero-tags">
            <span className="tev-pill">{stats.total} purchase order{stats.total !== 1 ? "s" : ""}</span>
            <span className="tev-pill">{money(stats.value)} ordered</span>
          </div>
        </div>
        <div className="tev-hero-actions">
          <button type="button" className="tev-btn tev-btn-ghost-light" onClick={downloadPOs} disabled={busy === "po"}>
            {busy === "po" ? <Loader2 size={15} className="tev-spin" /> : <Receipt size={15} />} Purchase Orders
          </button>
        </div>
      </div>

      {error && <Alert type="error">{error}</Alert>}
      {success && <Alert type="success">{success}</Alert>}

      <div className="tev-stats">
        <div className="tev-stat accent-red">
          <div className="tev-stat-icon tone-red"><Send size={20} /></div>
          <div><div className="tev-stat-value">{stats.notSent}</div><div className="tev-stat-label">Link not sent</div></div>
        </div>
        <div className="tev-stat accent-amber">
          <div className="tev-stat-icon tone-amber"><Clock size={20} /></div>
          <div><div className="tev-stat-value">{stats.awaiting}</div><div className="tev-stat-label">Awaiting delivery</div></div>
        </div>
        <div className="tev-stat accent-blue">
          <div className="tev-stat-icon tone-blue"><PackageOpen size={20} /></div>
          <div><div className="tev-stat-value">{stats.partial}</div><div className="tev-stat-label">Partly received</div></div>
        </div>
        <div className="tev-stat accent-green">
          <div className="tev-stat-icon tone-green"><PackageCheck size={20} /></div>
          <div><div className="tev-stat-value">{stats.done}</div><div className="tev-stat-label">Finished</div></div>
        </div>
      </div>

      {stats.notSent > 0 && (
        <div className="tev-banner amber">
          <AlertTriangle size={20} />
          <div className="tev-banner-body">
            <h3>{stats.notSent} order{stats.notSent !== 1 ? "s have" : " has"} no delivery link yet</h3>
            <p>Requesters can't record what arrives until they get the link. Send it from the order below.</p>
          </div>
        </div>
      )}

      {pos.length === 0 ? (
        <div className="tev-card">
          <div className="tev-empty">
            <Inbox size={34} color="var(--s)" />
            <strong>No purchase orders for this job</strong>
            <span>Raise the Purchase Orders first, then come back here to manage delivery.</span>
          </div>
        </div>
      ) : (
        pos.map((po) => {
          const st = STATE[po.deliveryState] || { label: po.deliveryState, cls: "gray" };
          const finished = po.deliveryState === "COMPLETE" || po.deliveryState === "CLOSED";
          const pct = po.progress.ordered > 0 ? Math.round((po.progress.accepted / po.progress.ordered) * 100) : 0;
          const unsent = po.requesters.filter((r) => !r.lineStatus).length;
          const sendable = po.requesters.filter((r) => !["COMPLETE", "CLOSED"].includes(r.lineStatus)).length;

          return (
            <div className="tev-card" key={po.poId}>
              <div className="tev-card-head">
                <div>
                  <h2 className="tev-card-title"><Building2 size={18} /> {po.supplierName}</h2>
                  <p className="tev-card-sub">
                    {po.poNumber} · {po.itemCount || 0} item{po.itemCount !== 1 ? "s" : ""} · {money(po.totalAmount)}
                  </p>
                </div>
                <span className={`tev-pill ${st.cls}`}>{st.label}</span>
              </div>

              <div className="pod-overall">
                <div className="pod-overall-bar">
                  <span className={pct >= 100 ? "full" : po.shortClosed ? "closed" : ""} style={{ width: `${pct}%` }} />
                </div>
                <div className="pod-overall-text">
                  <strong>{po.progress.accepted}</strong> of {po.progress.ordered} units received
                </div>
              </div>

              <Trail po={po} />

              {po.shortClosed && (
                <div className="pod-closed-note">
                  <Ban size={16} />
                  <div>
                    <strong>Closed on {fmtDate(po.closedAt)}.</strong> {po.shortCloseReason}
                  </div>
                </div>
              )}

              <div className="tev-card-body pod-body">
                <div className="cmt-facts">
                  <div>
                    <div className="cmt-fact-label"><MapPin size={11} /> Deliver to</div>
                    <div className="cmt-fact-value">{po.deliveryLocation || "—"}</div>
                  </div>
                  <div>
                    <div className="cmt-fact-label"><CalendarClock size={11} /> Deadline</div>
                    <div className="cmt-fact-value">{fmtDate(po.deliveryDeadline)}</div>
                  </div>
                  <div>
                    <div className="cmt-fact-label"><Mail size={11} /> Supplier email</div>
                    <div className="cmt-fact-value">{po.supplierEmail || "Not recorded"}</div>
                  </div>
                </div>

                <GatePassSection po={po} finished={finished} />

                <section className="pod-section">
                  <div className="pod-section-head">
                    <h3><Users size={16} /> Requesters on this order</h3>
                    {!finished && sendable > 0 && po.requesters.length > 1 && (
                      <button
                        type="button"
                        className={`tev-btn tev-btn-sm ${unsent > 0 ? "tev-btn-primary" : "tev-btn-outline"}`}
                        onClick={() => sendLink(po)}
                        disabled={busy === `link-${po.poId}`}
                      >
                        {busy === `link-${po.poId}` ? <Loader2 size={13} className="tev-spin" /> : <Send size={13} />}
                        {unsent > 0 ? "Send to all" : "Remind all"}
                      </button>
                    )}
                  </div>

                  {po.requesters.length === 0 ? (
                    <p className="cmt-hint" style={{ margin: 0 }}>No requester is linked to the items on this order.</p>
                  ) : (
                    <div className="pod-people">
                      {po.requesters.map((r) => {
                        const ls = LINE[r.lineStatus] || LINE.null;
                        const rkey = `link-${po.poId}-${r.requesterId}`;
                        const canSend = !finished && !["COMPLETE", "CLOSED"].includes(r.lineStatus);
                        const reqNos = [...new Set(r.items.map((i) => i.requestNo).filter(Boolean))].join(", ");
                        return (
                          <div className={`pod-person st-${r.lineStatus || "NONE"}`} key={r.requesterId}>
                            <div className="pod-person-head">
                              <div className="pod-avatar">{initials(r.requesterName)}</div>
                              <div className="pod-person-id">
                                <div className="pod-person-name">{r.requesterName}</div>
                                <div className="pod-person-sub">{[r.department, reqNos].filter(Boolean).join(" · ")}</div>
                              </div>
                              <span className={`tev-pill ${ls.cls}`}>{ls.label}</span>
                            </div>
                            <div className="pod-meters">
                              {r.items.map((it) => <Meter key={it.index} item={it} />)}
                            </div>
                            <div className="pod-person-foot">
                              <span className="pod-sent">
                                {r.lineStatus
                                  ? `Sent ${r.sentCount > 1 ? `${r.sentCount} times, last ` : ""}${fmtDate(r.lastSentAt)}`
                                  : "Link not sent yet"}
                              </span>
                              {canSend && (
                                <button
                                  type="button"
                                  className={`tev-btn tev-btn-sm ${r.lineStatus ? "tev-btn-outline" : "tev-btn-primary"}`}
                                  onClick={() => sendLink(po, r)}
                                  disabled={busy === rkey}
                                >
                                  {busy === rkey ? <Loader2 size={13} className="tev-spin" /> : <Send size={13} />}
                                  {r.lineStatus ? "Remind" : "Send link"}
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>

                <section className="pod-section">
                  <div className="pod-section-head">
                    <h3><PackageCheck size={16} /> Deliveries recorded</h3>
                    <span className="tev-muted">{po.receipts.length} so far</span>
                  </div>
                  {po.receipts.length === 0 ? (
                    <p className="cmt-hint" style={{ margin: 0 }}>Nothing recorded yet. Each time a requester records goods, it shows here with its delivery note.</p>
                  ) : (
                    <ol className="pod-timeline">
                      {po.receipts.map((rc) => {
                        const rej = rc.items.reduce((s, i) => s + Number(i.rejected || 0), 0);
                        return (
                          <li key={rc.id} className={rej > 0 ? "has-rej" : ""}>
                            <div className="pod-tl-date">{fmtDate(rc.receiptDate)}</div>
                            <div className="pod-tl-main">
                              <div className="pod-tl-title">
                                {rc.receivedByName}
                                {rc.receivedByName !== rc.requesterName && <span className="tev-muted"> for {rc.requesterName}</span>}
                              </div>
                              <div className="pod-tl-items">
                                {rc.items.map((i) => (
                                  <span key={i.index} className="pod-tl-chip">
                                    {i.itemName}: {i.accepted} accepted
                                    {Number(i.rejected) > 0 && <em> · {i.rejected} rejected ({i.rejectReason})</em>}
                                  </span>
                                ))}
                              </div>
                              {(rc.supplierReference || rc.remarks) && (
                                <div className="tev-muted">
                                  {[rc.supplierReference && `Supplier ref ${rc.supplierReference}`, rc.remarks].filter(Boolean).join(" · ")}
                                </div>
                              )}
                            </div>
                            <div className="pod-tl-actions">
                              <span className={`tev-pill ${rc.billed ? "purple" : "gray"}`}>{rc.billed ? "Billed" : "Not billed"}</span>
                              {rc.noteId && (
                                <button
                                  type="button"
                                  className="tev-btn tev-btn-sm tev-btn-outline"
                                  onClick={() => downloadNote(rc)}
                                  disabled={busy === `note-${rc.id}`}
                                >
                                  {busy === `note-${rc.id}` ? <Loader2 size={13} className="tev-spin" /> : <FileText size={13} />}
                                  {rc.noteNumber}
                                </button>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ol>
                  )}
                </section>

                <section className="pod-section">
                  <div className="pod-section-head">
                    <h3><Receipt size={16} /> Payment</h3>
                  </div>
                  {po.unbilledValue > 0 && (
                    <div className="pod-ready">
                      <div className="pod-ready-text">
                        <strong>{finished ? "Ready for the payment voucher" : "Received items can be paid now"}</strong>
                        <span>
                          {money(po.unbilledValue)} received and not yet paid
                          {finished ? ". Create the voucher to finish this order." : ". You can pay this part now or wait for the rest."}
                        </span>
                      </div>
                      <button type="button" className="tev-btn tev-btn-primary" onClick={() => setVoucherPo(po)}>
                        <Receipt size={15} /> Create payment voucher
                      </button>
                    </div>
                  )}

                  <div className="pod-pay">
                    {po.vouchers.map((v) => (
                      <button
                        key={v.id}
                        type="button"
                        className="pod-voucher"
                        onClick={() => downloadVoucher(v)}
                        disabled={busy === `voucher-${v.id}`}
                        title="Download voucher"
                      >
                        {busy === `voucher-${v.id}` ? (
                          <Loader2 size={15} className="tev-spin" />
                        ) : v.voucherType ? (
                          <span className={`pod-vtype t-${v.voucherType}`}>{v.voucherType}</span>
                        ) : (
                          <Receipt size={15} />
                        )}
                        <span>
                          <strong>{v.voucherNumber}{v.financialYear ? ` / ${v.financialYear}` : ""}</strong>
                          <small>
                            {money(v.netPayable ?? v.amount)} · {v.isPartial ? "Part payment" : "Final"} · {fmtDate(v.date)}
                            {v.objectCode ? ` · ${v.objectCode}` : ""}
                          </small>
                        </span>
                      </button>
                    ))}
                    {po.vouchers.length === 0 && po.unbilledValue <= 0 && (
                      <p className="cmt-hint" style={{ margin: 0 }}>
                        {po.deliveryState === "CLOSED"
                          ? "Nothing was received on this order, so there is nothing to pay."
                          : "When goods are received, create the payment voucher here (R – Recurrent or C – Capital)."}
                      </p>
                    )}
                    {finished && po.vouchers.length > 0 && po.unbilledValue <= 0 && (
                      <p className="pod-paid"><CheckCircle2 size={15} /> Fully paid by voucher</p>
                    )}
                  </div>

                  {!finished && closing !== po.poId && (
                    <div className="pod-actions">
                      <button
                        type="button"
                        className="tev-btn tev-btn-outline pod-btn-danger"
                        onClick={() => { setClosing(po.poId); setCloseReason(""); }}
                      >
                        <XCircle size={15} /> Close order short
                      </button>
                    </div>
                  )}

                  {!finished && closing === po.poId && (
                    <div className="pod-close-box">
                      <h4>Close {po.poNumber} before everything arrives?</h4>
                      <p>
                        Use this when the supplier can't deliver the rest. Open requesters are told, nothing more
                        can be recorded on this order, and you then create the voucher for what was received.
                      </p>
                      <textarea
                        rows={2}
                        value={closeReason}
                        onChange={(e) => setCloseReason(e.target.value)}
                        placeholder="Reason, e.g. supplier confirmed the remaining stock is unavailable"
                      />
                      <div className="pod-actions">
                        <button
                          type="button"
                          className="tev-btn tev-btn-danger"
                          onClick={() => closeOrder(po)}
                          disabled={busy === `close-${po.poId}` || !closeReason.trim()}
                        >
                          {busy === `close-${po.poId}` ? <Loader2 size={15} className="tev-spin" /> : <Ban size={15} />}
                          Close order
                        </button>
                        <button type="button" className="tev-btn tev-btn-outline" onClick={() => setClosing(null)}>
                          Keep open
                        </button>
                      </div>
                    </div>
                  )}
                </section>
              </div>
            </div>
          );
        })
      )}
      {voucherPo && (
        <VoucherModal po={voucherPo} onClose={() => setVoucherPo(null)} onCreated={onVoucherCreated} />
      )}
    </div>
  );
}
