import { useEffect, useMemo, useRef, useState } from "react";
import { X, Loader2, Receipt, ArrowLeft, Check, Trash2, Plus, RotateCcw, Building2, ChevronDown } from "lucide-react";
import api from "../api/client";
import { dialog } from "../utils/dialog";
import "./VoucherModal.css";

const money = (v) =>
  `Rs. ${Number(v || 0).toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const TYPES = [
  {
    key: "R",
    title: "Recurrent",
    hint: "Day-to-day running costs, like consumables, chemicals, stationery, repairs and services.",
  },
  {
    key: "C",
    title: "Capital",
    hint: "Lasting assets, like equipment, machinery, furniture and building work.",
  },
];

function ObjectCodePicker({ value, onChange, codes, setCodes, type }) {
  const [open, setOpen] = useState(false);
  const [desc, setDesc] = useState("");
  const [busy, setBusy] = useState(false);
  const boxRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  const q = value.trim().toLowerCase();
  const list = codes
    .filter((c) => !q || c.code.toLowerCase().includes(q) || String(c.description || "").toLowerCase().includes(q))
    .sort((a, b) => (a.voucher_type === type ? 0 : 1) - (b.voucher_type === type ? 0 : 1));
  const exact = codes.some((c) => c.code.toLowerCase() === q);

  const save = async () => {
    setBusy(true);
    try {
      const res = await api.post("/committee-reports/voucher-object-codes", { code: value.trim(), description: desc, voucherType: type });
      setCodes((prev) => [res.data.data, ...prev.filter((c) => c.id !== res.data.data.id)]);
      setDesc("");
      setOpen(false);
    } catch (err) {
      await dialog.alert(err.response?.data?.message || "Couldn't save the object code", { title: "Not saved", tone: "danger" });
    } finally {
      setBusy(false);
    }
  };

  const remove = async (c) => {
    const ok = await dialog.confirm(`Remove ${c.code} from the saved list? Vouchers already made with it are not changed.`, {
      title: "Remove object code?", tone: "danger", confirmText: "Remove",
    });
    if (!ok) return;
    try {
      await api.delete(`/committee-reports/voucher-object-codes/${c.id}`);
      setCodes((prev) => prev.filter((x) => x.id !== c.id));
      if (value === c.code) onChange("");
    } catch (err) {
      await dialog.alert(err.response?.data?.message || "Couldn't remove the object code", { title: "Not removed", tone: "danger" });
    }
  };

  return (
    <div className="vm-combo" ref={boxRef}>
      <div className="vm-combo-input">
        <input
          className="vm-input mono"
          value={value}
          onChange={(e) => { onChange(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          placeholder="e.g. 02-26-0605"
          aria-label="Object code"
          aria-expanded={open}
        />
        <button type="button" className="vm-combo-toggle" onClick={() => setOpen((v) => !v)} aria-label="Show saved codes">
          <ChevronDown size={16} />
        </button>
      </div>
      {open && (
        <div className="vm-combo-menu" role="listbox">
          {list.length === 0 && !q && <div className="vm-combo-empty">No saved codes yet. Type one to add it.</div>}
          {list.map((c) => (
            <div key={c.id} className={`vm-combo-opt ${c.code === value ? "is-selected" : ""}`}>
              <button type="button" className="vm-combo-pick" onClick={() => { onChange(c.code); setOpen(false); }}>
                <span className="mono">{c.code}</span>
                {c.description && <small>{c.description}</small>}
                {c.voucher_type && <em className={`t-${c.voucher_type}`}>{c.voucher_type}</em>}
              </button>
              <button type="button" className="vm-combo-del" onClick={() => remove(c)} aria-label={`Remove ${c.code}`} title="Remove from list">
                <Trash2 size={14} />
              </button>
            </div>
          ))}
          {q && !exact && (
            <div className="vm-combo-new">
              <div className="vm-combo-new-title"><Plus size={14} /> Save <span className="mono">{value.trim()}</span> as a new code</div>
              <div className="vm-combo-new-row">
                <input className="vm-input" value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="What it's for (optional)" />
                <button type="button" className="vm-btn vm-btn-soft" onClick={save} disabled={busy}>
                  {busy ? <Loader2 size={14} className="vm-spin" /> : <Check size={14} />} Save
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function VoucherModal({ po, onClose, onCreated, draftUrl, submitUrl }) {
  const [draft, setDraft] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [step, setStep] = useState(1);
  const [codes, setCodes] = useState([]);
  const [form, setForm] = useState(null);
  const [nextNo, setNextNo] = useState({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const res = await api.get(draftUrl || `/committee-reports/pos/${po.poId}/voucher-draft`);
        const d = res.data.data;
        setDraft(d);
        setCodes(d.objectCodes || []);
        setNextNo({ [`R-${d.financialYear}`]: d.nextNo.R, [`C-${d.financialYear}`]: d.nextNo.C });
        setForm({
          voucherType: "",
          financialYear: d.financialYear,
          voucherNo: "",
          voucherDate: d.voucherDate,
          objectCode: "",
          description: d.description || "",
          invoiceNo: d.invoiceNo || "",
          inventoryNo: "",
          ledgerFolio: d.ledgerFolio || "",
          payeeAddress: d.payeeAddress || "",
          orderNo: d.orderNo || "",
          approvalLabel: d.approvalLabel || "",
          authorityRef: d.authorityRef || "",
          stampFee: String(d.stampFee ?? 0),
          annexures: d.annexures || {},
        });
      } catch (err) {
        setLoadError(err.response?.data?.message || "Couldn't prepare the voucher");
      }
    })();
  }, [po.poId, draftUrl]);

  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape" && !saving) onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose, saving]);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const setAnn = (k, v) => setForm((f) => ({ ...f, annexures: { ...f.annexures, [k]: v } }));

  const fetchNext = async (type, year) => {
    const key = `${type}-${year}`;
    if (nextNo[key]) return nextNo[key];
    try {
      const res = await api.get("/committee-reports/vouchers/next-number", { params: { type, year } });
      const n = res.data.data.next;
      setNextNo((m) => ({ ...m, [key]: n }));
      return n;
    } catch {
      return "";
    }
  };

  const chooseType = async (type) => {
    const n = await fetchNext(type, form.financialYear);
    setForm((f) => ({ ...f, voucherType: type, voucherNo: n }));
    setStep(2);
  };

  const changeYear = async (year) => {
    set("financialYear", year);
    if (String(year).length === 4 && form.voucherType) {
      const n = await fetchNext(form.voucherType, Number(year));
      if (n) set("voucherNo", n);
    }
  };

  const switchType = async (type) => {
    const n = await fetchNext(type, form.financialYear);
    setForm((f) => ({ ...f, voucherType: type, voucherNo: n || f.voucherNo }));
  };

  const stamp = Number(form?.stampFee || 0);
  const net = useMemo(() => (draft ? Math.max(draft.payableAmount - (Number.isFinite(stamp) ? stamp : 0), 0) : 0), [draft, stamp]);
  const suggested = form ? nextNo[`${form.voucherType}-${form.financialYear}`] : "";

  const submit = async () => {
    setError("");
    if (!form.voucherNo.trim()) return setError("Enter the voucher number");
    if (!form.objectCode.trim()) return setError("Enter or select the object code");
    if (!form.description.trim()) return setError("Enter what this payment is for");
    if (!form.invoiceNo.trim()) return setError("Enter the supplier's invoice number");
    setSaving(true);
    try {
      const res = await api.post(submitUrl || `/committee-reports/pos/${po.poId}/vouchers`, {
        ...form,
        financialYear: Number(form.financialYear),
        stampFee: form.stampFee === "" ? 0 : Number(form.stampFee),
      });
      onCreated(res.data.data);
    } catch (err) {
      setError(err.response?.data?.message || "Couldn't create the voucher");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="vm-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget && !saving) onClose(); }}>
      <div className="vm-dialog" role="dialog" aria-modal="true" aria-labelledby="vm-title">
        <header className="vm-head">
          {step === 2 && (
            <button type="button" className="vm-icon-btn" onClick={() => setStep(1)} aria-label="Back to voucher type">
              <ArrowLeft size={18} />
            </button>
          )}
          <div className="vm-head-main">
            <h2 id="vm-title">Payment voucher</h2>
            <p><Building2 size={13} /> {po.supplierName} · {po.poNumber}</p>
          </div>
          <button type="button" className="vm-icon-btn" onClick={onClose} disabled={saving} aria-label="Close">
            <X size={18} />
          </button>
        </header>

        {!draft && !loadError && <div className="vm-state"><Loader2 size={20} className="vm-spin" /> Preparing the voucher…</div>}
        {loadError && <div className="vm-state vm-error">{loadError}</div>}

        {draft && form && step === 1 && (
          <div className="vm-body">
            <div className="vm-amount-hero">
              <span>{draft.isPartial ? "Part payment for received items" : "Payment for the full order"}</span>
              <strong>{money(draft.payableAmount)}</strong>
            </div>
            <h3 className="vm-step-title">Which voucher is this?</h3>
            <div className="vm-types">
              {TYPES.map((t) => (
                <button key={t.key} type="button" className={`vm-type t-${t.key}`} onClick={() => chooseType(t.key)}>
                  <span className="vm-type-letter">{t.key}</span>
                  <span className="vm-type-text">
                    <strong>{t.title}</strong>
                    <small>{t.hint}</small>
                    <em>Next number: {t.key} - {draft.nextNo[t.key]}</em>
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {draft && form && step === 2 && (
          <>
            <div className="vm-body vm-form">
              <section className="vm-sec">
                <div className="vm-seg" role="radiogroup" aria-label="Voucher type">
                  {TYPES.map((t) => (
                    <button key={t.key} type="button" role="radio" aria-checked={form.voucherType === t.key}
                      className={form.voucherType === t.key ? `active t-${t.key}` : ""} onClick={() => switchType(t.key)}>
                      {t.key} · {t.title}
                    </button>
                  ))}
                </div>
                <div className="vm-grid g4">
                  <label>
                    <span>Voucher No.</span>
                    <div className="vm-prefix">
                      <b>{form.voucherType} -</b>
                      <input className="vm-input mono" value={form.voucherNo} onChange={(e) => set("voucherNo", e.target.value)} />
                    </div>
                    {suggested && suggested !== form.voucherNo && (
                      <button type="button" className="vm-mini-link" onClick={() => set("voucherNo", suggested)}>
                        <RotateCcw size={12} /> Use next free: {suggested}
                      </button>
                    )}
                  </label>
                  <label>
                    <span>Financial year</span>
                    <input className="vm-input" type="number" value={form.financialYear} onChange={(e) => changeYear(e.target.value)} />
                  </label>
                  <label>
                    <span>Date</span>
                    <input className="vm-input" type="date" value={form.voucherDate} onChange={(e) => set("voucherDate", e.target.value)} />
                  </label>
                  <label>
                    <span>Object code</span>
                    <ObjectCodePicker value={form.objectCode} onChange={(v) => set("objectCode", v)} codes={codes} setCodes={setCodes} type={form.voucherType} />
                  </label>
                </div>
              </section>

              <section className="vm-sec">
                <h4>Payable to</h4>
                <div className="vm-grid g2">
                  <label>
                    <span>Supplier</span>
                    <input className="vm-input" value={draft.supplierName} readOnly />
                  </label>
                  <label>
                    <span>Address</span>
                    <textarea className="vm-input" rows={2} value={form.payeeAddress} onChange={(e) => set("payeeAddress", e.target.value)} />
                  </label>
                </div>
              </section>

              <section className="vm-sec">
                <h4>Payment details</h4>
                <div className="vm-grid g3">
                  <label className="span3">
                    <span>Being payment for</span>
                    <input className="vm-input" value={form.description} onChange={(e) => set("description", e.target.value)} placeholder="e.g. Chemicals" />
                  </label>
                  <label>
                    <span>Invoice No.</span>
                    <input className="vm-input" value={form.invoiceNo} onChange={(e) => set("invoiceNo", e.target.value)} />
                  </label>
                  <label>
                    <span>Inventory No.</span>
                    <input className="vm-input" value={form.inventoryNo} onChange={(e) => set("inventoryNo", e.target.value)} />
                  </label>
                  <label>
                    <span>Ledger folio</span>
                    <input className="vm-input" value={form.ledgerFolio} onChange={(e) => set("ledgerFolio", e.target.value)} />
                  </label>
                  <label>
                    <span>Order No.</span>
                    <input className="vm-input" value={form.orderNo} onChange={(e) => set("orderNo", e.target.value)} />
                  </label>
                  <label>
                    <span>Approval</span>
                    <input className="vm-input" value={form.approvalLabel} onChange={(e) => set("approvalLabel", e.target.value)} />
                  </label>
                  <label>
                    <span>Authority for payment</span>
                    <input className="vm-input" value={form.authorityRef} onChange={(e) => set("authorityRef", e.target.value)} />
                  </label>
                </div>
                {draft.deliveryNotes?.length > 0 && (
                  <p className="vm-note">Covers delivery notes {draft.deliveryNotes.join(", ")}</p>
                )}
              </section>

              <section className="vm-sec">
                <h4>Annexures</h4>
                <div className="vm-grid g5">
                  {[
                    ["count", "No. of annexures"],
                    ["invoice", "Invoice"],
                    ["inventory", "Inventory"],
                    ["order", "Order"],
                    ["approval", "Approval"],
                  ].map(([k, label]) => (
                    <label key={k}>
                      <span>{label}</span>
                      <input className="vm-input" value={form.annexures[k] || ""} onChange={(e) => setAnn(k, e.target.value)} />
                    </label>
                  ))}
                </div>
              </section>

              <section className="vm-sec vm-totals">
                <div className="vm-row"><span>Total value without VAT</span><b>{money(draft.amountWithoutVat)}</b></div>
                <div className="vm-row"><span>VAT {draft.vatPercentage}%</span><b>{draft.vatAmount > 0 ? money(draft.vatAmount) : "—"}</b></div>
                <div className="vm-row strong"><span>Total amount</span><b>{money(draft.payableAmount)}</b></div>
                <div className="vm-row">
                  <span>
                    (−) Stamp fee
                    <small>Rs. {draft.stampRule.fee} when the total is over Rs. {Number(draft.stampRule.threshold).toLocaleString("en-LK")}</small>
                  </span>
                  <input className="vm-input vm-stamp" type="number" min="0" step="0.01" value={form.stampFee} onChange={(e) => set("stampFee", e.target.value)} />
                </div>
                <div className="vm-row net"><span>Net payable</span><b>{money(net)}</b></div>
              </section>
            </div>

            <footer className="vm-foot">
              {error && <div className="vm-error-line" role="alert">{error}</div>}
              <button type="button" className="vm-btn vm-btn-ghost" onClick={() => setStep(1)} disabled={saving}>Back</button>
              <button type="button" className="vm-btn vm-btn-primary" onClick={submit} disabled={saving}>
                {saving ? <Loader2 size={15} className="vm-spin" /> : <Receipt size={15} />}
                Create {form.voucherType} voucher
              </button>
            </footer>
          </>
        )}
      </div>
    </div>
  );
}
