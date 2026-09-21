import { useEffect, useState } from "react";
import { Zap, FileText, Download, Trash2, Pencil, Send, Undo2, CheckCircle2 } from "lucide-react";
import Card from "./Card";
import Button from "./Button";
import Input from "./Input";
import TextArea from "./TextArea";
import Alert from "./Alert";
import { urgentEndpoints as ep } from "../api/urgentEndpoints";
import "./UrgentProcurementPanel.css";
import { dialog } from "../utils/dialog";

const URGENT_STATUSES = ["APPROVED", "URGENT_SUBMITTED", "URGENT_PO_GENERATED", "COMPLETED"];

const money = (v) => (v === null || v === undefined || v === "" ? "—" : `Rs. ${Number(v).toFixed(2)}`);
const day = (d) => (d ? new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "—");
const dateInput = (d) => (d ? String(d).slice(0, 10) : "");
const errMsg = (e, fallback) => e?.response?.data?.message || fallback;

function FileList({ files, canRemove, onRemove }) {
  const [busy, setBusy] = useState(null);
  if (!files.length) return null;

  const open = async (f, download) => {
    setBusy(f.id);
    try {
      const res = await ep.fileBlob(f.id, download);
      const url = URL.createObjectURL(new Blob([res.data], { type: f.file_type || "application/octet-stream" }));
      if (download) {
        const a = document.createElement("a");
        a.href = url;
        a.download = f.original_name;
        a.click();
      } else {
        window.open(url, "_blank", "noopener");
      }
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } finally {
      setBusy(null);
    }
  };

  return (
    <ul className="up-files">
      {files.map((f) => (
        <li key={f.id}>
          <button type="button" className="up-file-name" onClick={() => open(f, false)} disabled={busy === f.id}>
            <FileText size={15} /> {f.original_name}
          </button>
          <button type="button" className="up-icon-btn" title="Download" onClick={() => open(f, true)}>
            <Download size={15} />
          </button>
          {canRemove && (
            <button type="button" className="up-icon-btn danger" title="Remove" onClick={() => onRemove(f)}>
              <Trash2 size={15} />
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}

function FilePicker({ label, files, setFiles }) {
  return (
    <div className="form-group up-picker">
      <label>{label}</label>
      <input
        type="file"
        multiple
        accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,.jpg,.jpeg,.png,.gif,.webp,.bmp,.tif,.tiff"
        onChange={(e) => setFiles(Array.from(e.target.files || []))}
      />
      {files.length > 0 && <span className="up-hint">{files.length} file(s) selected</span>}
    </div>
  );
}

function Row({ k, v }) {
  return (
    <div className="up-row">
      <span className="up-k">{k}</span>
      <span className="up-v">{v || "—"}</span>
    </div>
  );
}

export default function UrgentProcurementPanel({ request, onChanged }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [editQuote, setEditQuote] = useState(false);
  const [editDelivery, setEditDelivery] = useState(false);
  const [quote, setQuote] = useState({});
  const [delivery, setDelivery] = useState({});
  const [po, setPo] = useState({});
  const [returnReason, setReturnReason] = useState("");
  const [showReturn, setShowReturn] = useState(false);
  const [quoteFiles, setQuoteFiles] = useState([]);
  const [deliveryFiles, setDeliveryFiles] = useState([]);
  const [poFiles, setPoFiles] = useState([]);

  const applies = request?.procurement_method === "URGENT_SQ" && URGENT_STATUSES.includes(request?.status);

  const load = async () => {
    try {
      const res = await ep.get(request.id);
      const d = res.data.data;
      const r = d.record || {};
      setData(d);
      setQuote({
        supplier_name: r.supplier_name || "",
        supplier_phone: r.supplier_phone || "",
        supplier_email: r.supplier_email || "",
        supplier_address: r.supplier_address || "",
        quotation_ref: r.quotation_ref || "",
        quotation_date: dateInput(r.quotation_date),
        quotation_amount: r.quotation_amount ?? "",
      });
      setDelivery({
        delivered_on: dateInput(r.delivered_on),
        delivery_note_ref: r.delivery_note_ref || "",
        delivery_remarks: r.delivery_remarks || "",
      });
      setPo({
        po_number: r.po_number || "",
        po_date: dateInput(r.po_date) || new Date().toISOString().slice(0, 10),
        po_amount: r.po_amount ?? r.quotation_amount ?? "",
        po_notes: r.po_notes || "",
      });
      setEditQuote(!r.quotation_recorded_at);
      setEditDelivery(!r.delivery_recorded_at);
    } catch (e) {
      setError(errMsg(e, "Could not load the urgent purchase details"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (applies) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request?.id, request?.status]);

  if (!applies) return null;
  if (loading) return <Card className="urgent-panel"><div className="section-body-padded">Loading urgent purchase…</div></Card>;
  if (!data) return error ? <Alert type="error">{error}</Alert> : null;

  const r = data.record || {};
  const files = data.files || [];
  const canEdit = data.permissions?.requester_can_edit;
  const isSupply = data.permissions?.supply_branch;
  const hasQuote = !!r.quotation_recorded_at;
  const hasDelivery = !!r.delivery_recorded_at;
  const byKind = (k) => files.filter((f) => f.kind === k);

  const run = async (fn, okFiles) => {
    setBusy(true);
    setError("");
    try {
      await fn();
      okFiles?.forEach((clear) => clear([]));
      await load();
      onChanged?.();
    } catch (e) {
      setError(errMsg(e, "Something went wrong. Please try again."));
    } finally {
      setBusy(false);
    }
  };

  const removeFile = async (f) => {
    const ok = await dialog.confirm(`${f.original_name} will be removed from this request.`, { title: "Remove file?", tone: "danger", confirmText: "Remove" });
    if (!ok) return;
    run(() => ep.removeFile(f.id));
  };

  const setQ = (k) => (e) => setQuote((s) => ({ ...s, [k]: e.target.value }));
  const setD = (k) => (e) => setDelivery((s) => ({ ...s, [k]: e.target.value }));
  const setP = (k) => (e) => setPo((s) => ({ ...s, [k]: e.target.value }));

  const statusText = {
    APPROVED: canEdit ? "Your action needed" : "With the requester",
    URGENT_SUBMITTED: "Waiting for purchase order",
    URGENT_PO_GENERATED: "Purchase order generated",
    COMPLETED: "Completed",
  }[request.status];

  return (
    <Card className="urgent-panel">
      <div className="section-header up-header">
        <Zap size={16} fill="currentColor" />
        <h2>Urgent Purchase</h2>
        <span className="up-status">{statusText}</span>
      </div>

      <div className="section-body-padded">
        {error && <Alert type="error">{error}</Alert>}

        {request.status === "APPROVED" && r.return_reason && (
          <Alert type="warning">
            <strong>Returned by Supply Branch{r.returned_by_name ? ` (${r.returned_by_name})` : ""}:</strong> {r.return_reason}
          </Alert>
        )}

        {canEdit && !hasQuote && (
          <p className="up-intro">
            This request is approved. Contact a supplier, record their quotation and the delivery below,
            then send everything to Supply Branch so they can generate the purchase order.
          </p>
        )}

        {/* 1 · Supplier and quotation */}
        <section className={`up-step ${hasQuote ? "is-done" : "is-open"}`}>
          <div className="up-step-head">
            <span className="up-num">{hasQuote ? <CheckCircle2 size={18} /> : 1}</span>
            <h3>Supplier and quotation</h3>
            {canEdit && hasQuote && !editQuote && (
              <button type="button" className="up-link" onClick={() => setEditQuote(true)}><Pencil size={14} /> Edit</button>
            )}
          </div>

          {canEdit && editQuote ? (
            <form
              className="up-form"
              onSubmit={(e) => {
                e.preventDefault();
                run(() => ep.saveQuotation(request.id, quote, quoteFiles), [setQuoteFiles]);
              }}
            >
              <div className="up-grid">
                <Input label="Supplier name *" value={quote.supplier_name} onChange={setQ("supplier_name")} required />
                <Input label="Phone" value={quote.supplier_phone} onChange={setQ("supplier_phone")} />
                <Input label="Email" type="email" value={quote.supplier_email} onChange={setQ("supplier_email")} />
                <Input label="Address" value={quote.supplier_address} onChange={setQ("supplier_address")} />
                <Input label="Quotation reference" value={quote.quotation_ref} onChange={setQ("quotation_ref")} />
                <Input label="Quotation date" type="date" value={quote.quotation_date} onChange={setQ("quotation_date")} />
                <Input label="Quoted amount (Rs.) *" type="number" min="0" step="0.01" value={quote.quotation_amount} onChange={setQ("quotation_amount")} required />
              </div>
              <FilePicker label={byKind("QUOTATION").length ? "Add more quotation files" : "Quotation document *"} files={quoteFiles} setFiles={setQuoteFiles} />
              <FileList files={byKind("QUOTATION")} canRemove={canEdit} onRemove={removeFile} />
              <div className="up-actions">
                {hasQuote && <Button type="button" variant="secondary" onClick={() => setEditQuote(false)} disabled={busy}>Cancel</Button>}
                <Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save quotation"}</Button>
              </div>
            </form>
          ) : hasQuote ? (
            <>
              <div className="up-summary">
                <Row k="Supplier" v={r.supplier_name} />
                <Row k="Contact" v={[r.supplier_phone, r.supplier_email].filter(Boolean).join(" · ")} />
                <Row k="Address" v={r.supplier_address} />
                <Row k="Quotation" v={[r.quotation_ref, day(r.quotation_date)].filter((x) => x && x !== "—").join(" · ")} />
                <Row k="Quoted amount" v={money(r.quotation_amount)} />
              </div>
              <FileList files={byKind("QUOTATION")} />
            </>
          ) : (
            <p className="up-muted">The requester has not recorded a supplier yet.</p>
          )}
        </section>

        {/* 2 · Delivery */}
        <section className={`up-step ${hasDelivery ? "is-done" : hasQuote ? "is-open" : "is-locked"}`}>
          <div className="up-step-head">
            <span className="up-num">{hasDelivery ? <CheckCircle2 size={18} /> : 2}</span>
            <h3>Delivery from supplier</h3>
            {canEdit && hasDelivery && !editDelivery && (
              <button type="button" className="up-link" onClick={() => setEditDelivery(true)}><Pencil size={14} /> Edit</button>
            )}
          </div>

          {!hasQuote ? (
            <p className="up-muted">Available after the quotation is saved.</p>
          ) : canEdit && editDelivery ? (
            <form
              className="up-form"
              onSubmit={(e) => {
                e.preventDefault();
                run(() => ep.saveDelivery(request.id, delivery, deliveryFiles), [setDeliveryFiles]);
              }}
            >
              <div className="up-grid">
                <Input label="Delivered on *" type="date" value={delivery.delivered_on} onChange={setD("delivered_on")} required />
                <Input label="Delivery note / invoice no." value={delivery.delivery_note_ref} onChange={setD("delivery_note_ref")} />
              </div>
              <TextArea label="Remarks" rows={2} value={delivery.delivery_remarks} onChange={setD("delivery_remarks")} placeholder="Condition of goods, quantity received, anything Supply Branch should know" />
              <FilePicker label="Delivery note, invoice or photos" files={deliveryFiles} setFiles={setDeliveryFiles} />
              <FileList files={byKind("DELIVERY")} canRemove={canEdit} onRemove={removeFile} />
              <div className="up-actions">
                {hasDelivery && <Button type="button" variant="secondary" onClick={() => setEditDelivery(false)} disabled={busy}>Cancel</Button>}
                <Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save delivery"}</Button>
              </div>
            </form>
          ) : hasDelivery ? (
            <>
              <div className="up-summary">
                <Row k="Delivered on" v={day(r.delivered_on)} />
                <Row k="Delivery note" v={r.delivery_note_ref} />
                <Row k="Remarks" v={r.delivery_remarks} />
              </div>
              <FileList files={byKind("DELIVERY")} />
            </>
          ) : (
            <p className="up-muted">Delivery not recorded yet.</p>
          )}
        </section>

        {/* 3 · Send to Supply Branch */}
        <section className={`up-step ${r.submitted_at ? "is-done" : hasQuote && hasDelivery ? "is-open" : "is-locked"}`}>
          <div className="up-step-head">
            <span className="up-num">{r.submitted_at ? <CheckCircle2 size={18} /> : 3}</span>
            <h3>Send to Supply Branch</h3>
          </div>
          {r.submitted_at ? (
            <p className="up-muted">Sent {day(r.submitted_at)}{r.submitted_by_name ? ` by ${r.submitted_by_name}` : ""}.</p>
          ) : canEdit ? (
            <div className="up-actions start">
              <Button
                disabled={busy || !hasQuote || !hasDelivery || editQuote || editDelivery}
                onClick={async () => {
                  const ok = await dialog.confirm(
                    "You won't be able to edit the supplier or delivery details afterwards unless Supply Branch returns it.",
                    { title: "Send to Supply Branch?", confirmText: "Send" },
                  );
                  if (ok) run(() => ep.submit(request.id));
                }}
              >
                <Send size={15} /> Send to Supply Branch
              </Button>
              {(!hasQuote || !hasDelivery) && <span className="up-hint">Save the quotation and delivery first.</span>}
            </div>
          ) : (
            <p className="up-muted">Not sent yet.</p>
          )}
        </section>

        {/* 4 · Purchase order (Supply Branch) */}
        <section className={`up-step ${r.po_generated_at ? "is-done" : request.status === "URGENT_SUBMITTED" ? "is-open" : "is-locked"}`}>
          <div className="up-step-head">
            <span className="up-num">{r.po_generated_at ? <CheckCircle2 size={18} /> : 4}</span>
            <h3>Purchase order</h3>
            <span className="up-owner">Supply Branch</span>
          </div>

          {r.po_generated_at ? (
            <>
              <div className="up-summary">
                <Row k="PO number" v={r.po_number} />
                <Row k="PO date" v={day(r.po_date)} />
                <Row k="Amount" v={money(r.po_amount)} />
                <Row k="Notes" v={r.po_notes} />
                <Row k="Generated by" v={r.po_generated_by_name} />
              </div>
              <FileList
                files={byKind("PO")}
                canRemove={isSupply && request.status === "URGENT_PO_GENERATED"}
                onRemove={removeFile}
              />
            </>
          ) : request.status === "URGENT_SUBMITTED" && isSupply ? (
            <>
              <form
                className="up-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  run(() => ep.generatePo(request.id, po, poFiles), [setPoFiles]);
                }}
              >
                <div className="up-grid">
                  <Input label="PO number *" value={po.po_number} onChange={setP("po_number")} required />
                  <Input label="PO date" type="date" value={po.po_date} onChange={setP("po_date")} />
                  <Input label="PO amount (Rs.)" type="number" min="0" step="0.01" value={po.po_amount} onChange={setP("po_amount")} />
                </div>
                <TextArea label="Notes" rows={2} value={po.po_notes} onChange={setP("po_notes")} />
                <FilePicker label="PO document" files={poFiles} setFiles={setPoFiles} />
                <div className="up-actions">
                  <Button type="button" variant="secondary" onClick={() => setShowReturn((v) => !v)} disabled={busy}>
                    <Undo2 size={15} /> Return to requester
                  </Button>
                  <Button type="submit" disabled={busy}>{busy ? "Saving…" : "Generate PO"}</Button>
                </div>
              </form>

              {showReturn && (
                <div className="up-return">
                  <TextArea
                    label="What does the requester need to fix? *"
                    rows={2}
                    value={returnReason}
                    onChange={(e) => setReturnReason(e.target.value)}
                  />
                  <div className="up-actions">
                    <Button
                      variant="danger"
                      disabled={busy || !returnReason.trim()}
                      onClick={() => run(async () => {
                        await ep.returnToRequester(request.id, returnReason);
                        setReturnReason("");
                        setShowReturn(false);
                      })}
                    >
                      Return request
                    </Button>
                  </div>
                </div>
              )}
            </>
          ) : (
            <p className="up-muted">
              {request.status === "URGENT_SUBMITTED" ? "Supply Branch is preparing the purchase order." : "Supply Branch generates the PO after the request is sent."}
            </p>
          )}
        </section>

        {request.status === "URGENT_PO_GENERATED" && isSupply && (
          <div className="up-actions">
            <Button
              variant="success"
              disabled={busy}
              onClick={async () => {
                const ok = await dialog.confirm(
                  "The requester will be notified and the request will be closed.",
                  { title: "Mark as completed?", tone: "success", confirmText: "Mark completed" },
                );
                if (ok) run(() => ep.complete(request.id));
              }}
            >
              <CheckCircle2 size={15} /> Mark as completed
            </Button>
          </div>
        )}

        {request.status === "COMPLETED" && r.completed_at && (
          <p className="up-done-note">
            Completed on {day(r.completed_at)}{r.completed_by_name ? ` by ${r.completed_by_name}` : ""}.
          </p>
        )}
      </div>
    </Card>
  );
}
