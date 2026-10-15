import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ChevronDown, ChevronUp, Download, Eye, FileText, Loader2, Paperclip, Send, Trash2, X } from "lucide-react";
import SupplierShell from "./SupplierShell";
import { supplierPortal, supplierSession, openBlobFile, blobErrorMessage } from "../../api/supplierPortalEndpoints";
import { longDate, closesText, stateTone, rs } from "./SupplierQuotations";
import { confirmSheet } from "./SupplierConfirm";

const CONDITIONS = [
  "Show taxes separately if you charge them.",
  "Give the trade name (brand) and country of origin of every item, or the quotation will not be considered.",
  "Give the validity period of your quotation. It must be at least 2 months.",
  "Delivery to the university is free, by the supplier.",
  "Any change to a rate must be authorised by the supplier.",
  "Be ready to supply the quoted items within one month of the order. Suppliers who fail to do so may be removed from the registered suppliers list.",
  "State the warranty period.",
  "Give your VAT registration number. If you are not VAT registered, quote the net value and attach a letter from the Inland Revenue Department confirming that you are not registered.",
  "University of Wayamba VAT No. 4091-57602-2525.",
];

const size = (b) => (!b ? "" : b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`);
const MAX_FILES = 10;

const emptyLine = (item) => ({
  request_item_id: item.request_item_id,
  unit_price: item.price?.unit_price ? String(Number(item.price.unit_price)) : "",
  brand: item.price?.brand || "",
  model: item.price?.model || "",
  country_of_origin: item.price?.country_of_origin || "",
  vat_registered: !!item.price?.vat_received,
  vat_percentage: item.price?.vat_received ? String(Number(item.price.vat_percentage || 0)) : "",
});

export default function SupplierQuotation() {
  const { jobId } = useParams();
  const navigate = useNavigate();
  const [q, setQ] = useState(null);
  const [error, setError] = useState("");
  const [lines, setLines] = useState([]);
  const [meta, setMeta] = useState({ vat_number: "", validity: "", warranty: "", delivery_period: "", notes: "" });
  const [files, setFiles] = useState([]);
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState("");
  const [showConditions, setShowConditions] = useState(false);
  const [openSpecs, setOpenSpecs] = useState({});
  const fileInput = useRef(null);
  const topRef = useRef(null);

  const apply = (data) => {
    setQ(data);
    setLines(data.items.map(emptyLine));
    setMeta({
      vat_number: data.submission?.vat_number || "",
      validity: data.submission?.validity || "",
      warranty: data.submission?.warranty || "",
      delivery_period: data.submission?.delivery_period || "",
      notes: data.submission?.notes || "",
    });
  };

  useEffect(() => {
    if (!supplierSession.token()) {
      navigate("/supplier/login", { replace: true });
      return;
    }
    supplierPortal.quotation(jobId)
      .then((r) => apply(r.data))
      .catch((err) => {
        if (err.response?.data?.code === "PASSWORD_CHANGE_REQUIRED") navigate("/supplier", { replace: true });
        else setError(err.response?.data?.message || "Could not open this quotation request.");
      });
  }, [jobId]);

  const setLine = (i, key, value) => setLines((prev) => prev.map((l, j) => (j === i ? { ...l, [key]: value } : l)));

  const totals = useMemo(() => {
    if (!q) return { net: 0, vat: 0 };
    return lines.reduce(
      (acc, l, i) => {
        const unit = Number(l.unit_price);
        if (!(unit > 0)) return acc;
        const net = unit * Number(q.items[i].quantity || 1);
        const vat = l.vat_registered ? (net * (Number(l.vat_percentage) || 0)) / 100 : 0;
        return { net: acc.net + net, vat: acc.vat + vat };
      },
      { net: 0, vat: 0 },
    );
  }, [lines, q]);

  const addFiles = (list) => {
    const incoming = Array.from(list || []);
    const big = incoming.find((f) => f.size > 20 * 1024 * 1024);
    if (big) {
      setError(`${big.name} is larger than 20 MB.`);
      return;
    }
    setError("");
    setFiles((prev) => [...prev, ...incoming].slice(0, MAX_FILES));
    if (fileInput.current) fileInput.current.value = "";
  };

  const openDoc = (d, download) =>
    openBlobFile(supplierPortal.quotationFile(d.id, download), d.original_name, download)
      .catch(async (err) => setError(await blobErrorMessage(err, "The file could not be opened.")));

  const removeDoc = async (d) => {
    const ok = await confirmSheet({ title: "Remove this document?", text: `${d.original_name} will be removed from your quotation.`, confirm: "Remove", tone: "danger", icon: "warning" });
    if (!ok) return;
    try {
      await supplierPortal.deleteQuotationDocument(jobId, d.id);
      setQ((prev) => ({ ...prev, documents: prev.documents.filter((x) => x.id !== d.id) }));
    } catch (err) {
      setError(err.response?.data?.message || "The document could not be removed.");
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setDone("");
    const first = !q.state.submitted_online;
    const ok = await confirmSheet({
      title: first ? "Send your quotation?" : "Send the changes?",
      text: `Total ${rs(totals.net + totals.vat)}. You can still change it until ${longDate(q.state.closes_on)}.`,
      confirm: first ? "Send quotation" : "Send changes",
      icon: "question",
    });
    if (!ok) return;
    const fd = new FormData();
    fd.append("items", JSON.stringify(lines));
    Object.entries(meta).forEach(([k, v]) => fd.append(k, v));
    files.forEach((f) => fd.append("files", f));
    setSending(true);
    try {
      const res = await supplierPortal.submitQuotation(jobId, fd);
      apply(res.data);
      setFiles([]);
      setDone(first ? "Your quotation was sent to the university." : "Your quotation was updated.");
      window.dispatchEvent(new Event("supplier-quotation-sent"));
      topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (err) {
      setError(err.response?.data?.message || "Your quotation could not be sent.");
    } finally {
      setSending(false);
    }
  };

  if (!q) {
    return (
      <SupplierShell signedIn>
        <Link to="/supplier/quotations" className="spl-back"><ArrowLeft size={16} /> Quotation requests</Link>
        {error ? <div className="spl-alert error">{error}</div> : <p className="spl-loading"><Loader2 size={18} className="spl-spin" /> Loading…</p>}
      </SupplierShell>
    );
  }

  const editable = q.state.can_submit;

  return (
    <SupplierShell signedIn>
      <div ref={topRef} />
      <Link to="/supplier/quotations" className="spl-back"><ArrowLeft size={16} /> Quotation requests</Link>

      <section className="spl-card spl-q-head">
        <div className="spl-q-title">
          <h1 className="spl-letter-title">Request for quotation {q.job_number}</h1>
          <span className={`spl-state ${stateTone(q.state)}`}>{q.state.label}</span>
        </div>
        <dl className="spl-facts spl-q-facts">
          <dt>Closing date</dt>
          <dd>
            {longDate(q.submission_deadline)}
            {q.state.late_allowed && <span className="spl-q-late"> · late submission allowed until {longDate(q.late_allowed_until)}</span>}
          </dd>
          {q.requested_delivery_date && (<><dt>Delivery needed by</dt><dd>{longDate(q.requested_delivery_date)}</dd></>)}
          {q.submission && (<><dt>Sent</dt><dd>{new Date(q.submission.last_submitted_at).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}</dd></>)}
        </dl>
        {editable && <p className="spl-q-closes">{closesText(q.state.closes_on)}. You can change your quotation until then.</p>}
        {q.additional_notes && <p className="spl-q-notes">{q.additional_notes}</p>}
        {q.has_letter && (
          <div className="spl-q-letter">
            <FileText size={18} />
            <span>Quotation letter (PDF)</span>
            <button type="button" className="spl-icon-btn" aria-label="View the quotation letter"
              onClick={() => openBlobFile(supplierPortal.quotationLetter(q.job_id, false), `Quotation letter ${q.job_number}.pdf`, false)
                .catch(async (err) => setError(await blobErrorMessage(err, "The letter could not be opened.")))}>
              <Eye size={17} />
            </button>
            <button type="button" className="spl-icon-btn" aria-label="Download the quotation letter"
              onClick={() => openBlobFile(supplierPortal.quotationLetter(q.job_id, true), `Quotation letter ${q.job_number}.pdf`, true)
                .catch(async (err) => setError(await blobErrorMessage(err, "The letter could not be downloaded.")))}>
              <Download size={17} />
            </button>
          </div>
        )}
        {q.state.received_by_university && (
          <div className="spl-alert info">The university recorded your quotation. To change it, contact the supply branch.</div>
        )}
        {!editable && !q.submission && !q.state.received_by_university && (
          <div className="spl-alert info">This request is closed. Contact the supply branch if you still want to quote.</div>
        )}
        <button type="button" className="spl-toggle" onClick={() => setShowConditions((v) => !v)} aria-expanded={showConditions}>
          {showConditions ? <ChevronUp size={16} /> : <ChevronDown size={16} />} Conditions of this quotation
        </button>
        {showConditions && (
          <ol className="spl-conditions">{CONDITIONS.map((c) => <li key={c}>{c}</li>)}</ol>
        )}
      </section>

      {done && <div className="spl-alert success spl-gap">{done}</div>}

      <form className="spl-stack spl-gap" onSubmit={submit}>
        <section className="spl-card">
          <h2 className="spl-h2">Items and prices</h2>
          <p className="spl-muted spl-q-help">Quote the unit price in rupees. Leave the price empty for an item you do not supply.</p>
          <ol className="spl-items">
            {q.items.map((it, i) => {
              const l = lines[i] || {};
              const unit = Number(l.unit_price);
              const lineNet = unit > 0 ? unit * Number(it.quantity || 1) : 0;
              return (
                <li key={it.request_item_id} className="spl-item">
                  <div className="spl-item-head">
                    <div>
                      <strong>{it.item_name}</strong>
                      <span className="spl-item-qty">Quantity {it.quantity}</span>
                    </div>
                    {lineNet > 0 && <span className="spl-item-total">{rs(lineNet)}</span>}
                  </div>
                  {it.item_description && <p className="spl-item-desc">{it.item_description}</p>}
                  {it.technical_specifications && (
                    <>
                      <button type="button" className="spl-toggle small" onClick={() => setOpenSpecs((s) => ({ ...s, [i]: !s[i] }))} aria-expanded={!!openSpecs[i]}>
                        {openSpecs[i] ? <ChevronUp size={15} /> : <ChevronDown size={15} />} Specifications
                      </button>
                      {openSpecs[i] && <p className="spl-item-spec">{it.technical_specifications}</p>}
                    </>
                  )}

                  <fieldset className="spl-item-grid" disabled={!editable}>
                    <label className="spl-field spl-price">
                      <span>Unit price (Rs.)</span>
                      <input type="number" inputMode="decimal" min="0" step="0.01" value={l.unit_price} onChange={(e) => setLine(i, "unit_price", e.target.value)} placeholder="0.00" />
                    </label>
                    <label className="spl-field">
                      <span>Brand / trade name</span>
                      <input value={l.brand} onChange={(e) => setLine(i, "brand", e.target.value)} />
                    </label>
                    <label className="spl-field">
                      <span>Model</span>
                      <input value={l.model} onChange={(e) => setLine(i, "model", e.target.value)} />
                    </label>
                    <label className="spl-field">
                      <span>Country of origin</span>
                      <input value={l.country_of_origin} onChange={(e) => setLine(i, "country_of_origin", e.target.value)} />
                    </label>
                    <div className="spl-vat">
                      <label className="spl-check">
                        <input type="checkbox" checked={!!l.vat_registered} onChange={(e) => setLine(i, "vat_registered", e.target.checked)} />
                        <span>VAT charged</span>
                      </label>
                      {l.vat_registered && (
                        <label className="spl-field spl-vat-pct">
                          <span>VAT %</span>
                          <input type="number" inputMode="decimal" min="0" max="100" step="0.01" value={l.vat_percentage} onChange={(e) => setLine(i, "vat_percentage", e.target.value)} />
                        </label>
                      )}
                    </div>
                  </fieldset>
                </li>
              );
            })}
          </ol>
          <dl className="spl-sum">
            <dt>Total before VAT</dt><dd>{rs(totals.net)}</dd>
            {totals.vat > 0 && (<><dt>VAT</dt><dd>{rs(totals.vat)}</dd><dt>Total with VAT</dt><dd className="grand">{rs(totals.net + totals.vat)}</dd></>)}
          </dl>
        </section>

        <section className="spl-card">
          <h2 className="spl-h2">Quotation details</h2>
          <fieldset className="spl-form spl-plain" disabled={!editable}>
            <div className="spl-two">
              <label className="spl-field">
                <span>Quotation valid for</span>
                <input value={meta.validity} onChange={(e) => setMeta({ ...meta, validity: e.target.value })} placeholder="e.g. 3 months" />
              </label>
              <label className="spl-field">
                <span>VAT registration number <em>if VAT charged</em></span>
                <input value={meta.vat_number} onChange={(e) => setMeta({ ...meta, vat_number: e.target.value })} />
              </label>
              <label className="spl-field">
                <span>Warranty</span>
                <input value={meta.warranty} onChange={(e) => setMeta({ ...meta, warranty: e.target.value })} placeholder="e.g. 3 years" />
              </label>
              <label className="spl-field">
                <span>Delivery time after order</span>
                <input value={meta.delivery_period} onChange={(e) => setMeta({ ...meta, delivery_period: e.target.value })} placeholder="e.g. 2 weeks" />
              </label>
            </div>
            <label className="spl-field">
              <span>Notes for the university <em>optional</em></span>
              <textarea className="spl-textarea" rows={3} value={meta.notes} onChange={(e) => setMeta({ ...meta, notes: e.target.value })} />
            </label>
          </fieldset>
        </section>

        <section className="spl-card">
          <h2 className="spl-h2">Documents</h2>
          <p className="spl-muted spl-q-help">Attach your signed quotation, brochures, and the VAT or Inland Revenue letter.</p>
          {q.documents.length > 0 && (
            <ul className="spl-files">
              {q.documents.map((d) => (
                <li key={d.id}>
                  <FileText size={18} />
                  <span>{d.original_name}</span>
                  <button type="button" className="spl-icon-btn" aria-label={`View ${d.original_name}`} onClick={() => openDoc(d, false)}><Eye size={17} /></button>
                  <button type="button" className="spl-icon-btn" aria-label={`Download ${d.original_name}`} onClick={() => openDoc(d, true)}><Download size={17} /></button>
                  {editable && <button type="button" className="spl-icon-btn" aria-label={`Remove ${d.original_name}`} onClick={() => removeDoc(d)}><Trash2 size={17} /></button>}
                </li>
              ))}
            </ul>
          )}
          {editable && (
            <>
              <div className="spl-attach spl-gap-sm">
                <button type="button" className="spl-btn ghost" onClick={() => fileInput.current?.click()} disabled={files.length >= MAX_FILES}>
                  <Paperclip size={16} /> Attach documents
                </button>
                <small>Up to {MAX_FILES} files, 20 MB each</small>
                <input ref={fileInput} type="file" multiple hidden onChange={(e) => addFiles(e.target.files)} />
              </div>
              {files.length > 0 && (
                <ul className="spl-files">
                  {files.map((f, i) => (
                    <li key={`${f.name}-${i}`} className="new">
                      <FileText size={18} />
                      <span>{f.name}</span>
                      <small>{size(f.size)}</small>
                      <button type="button" className="spl-icon-btn" aria-label={`Remove ${f.name}`} onClick={() => setFiles(files.filter((_, j) => j !== i))}><X size={17} /></button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
          {!editable && q.documents.length === 0 && <p className="spl-muted">No documents.</p>}
        </section>

        {editable && (
          <section className="spl-card spl-submit">
            {error && <div className="spl-alert error" role="alert">{error}</div>}
            <p className="spl-muted">
              By sending, you confirm these prices for the university. You can change them until {longDate(q.state.closes_on)}.
            </p>
            <button type="submit" className="spl-btn primary block" disabled={sending}>
              {sending ? <Loader2 size={18} className="spl-spin" /> : <Send size={18} />}
              {sending ? "Sending…" : q.state.submitted_online ? "Update quotation" : "Send quotation"}
            </button>
          </section>
        )}
        {!editable && error && <div className="spl-alert error">{error}</div>}
      </form>
    </SupplierShell>
  );
}
