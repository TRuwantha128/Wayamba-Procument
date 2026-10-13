import { useEffect, useState } from "react";
import { Zap, FileText, Download, Trash2, Pencil, Send, Undo2, CheckCircle2, PackageCheck, UserCheck, Plus, Receipt, FileSpreadsheet } from "lucide-react";
import Card from "./Card";
import Button from "./Button";
import Input from "./Input";
import TextArea from "./TextArea";
import Alert from "./Alert";
import { urgentEndpoints as ep } from "../api/urgentEndpoints";
import { listSuppliers } from "../api/supplierEndpoints";
import useSupplierCategories from "../hooks/useSupplierCategories";
import VoucherModal from "./VoucherModal";
import "./UrgentProcurementPanel.css";
import { dialog } from "../utils/dialog";

const URGENT_STATUSES = ["APPROVED", "URGENT_SUBMITTED", "URGENT_PO_GENERATED", "COMPLETED"];

const money = (v) => (v === null || v === undefined || v === "" ? "—" : `Rs. ${Number(v).toFixed(2)}`);
const day = (d) => (d ? new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "—");
const dateInput = (d) => (d ? String(d).slice(0, 10) : "");
const errMsg = (e, fallback) => e?.response?.data?.message || fallback;
const CAMPUSES = ["Kuliyapitiya", "Makandura"];
const EMPTY_SUPPLIER = { name: "", email: "", mobile_no: "", category: "", address: "" };

const saveBlob = (res, fallbackName) => {
  const header = String(res.headers?.["content-disposition"] || "");
  const name = decodeURIComponent((header.match(/filename="?([^";]+)"?/) || [])[1] || fallbackName);
  const url = URL.createObjectURL(new Blob([res.data]));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
};

const priceMap = (items = []) =>
  Object.fromEntries(items.map((it) => [it.request_item_id, it.unit_price === null || it.unit_price === undefined ? "" : String(it.unit_price)]));
const priceList = (prices) =>
  JSON.stringify(Object.entries(prices).map(([id, v]) => ({ request_item_id: Number(id), unit_price: v === "" ? null : v })));

function FileList({ files, canRemove, onRemove }) {
  const [busy, setBusy] = useState(null);
  if (!files.length) return null;

  const open = async (f, download) => {
    setBusy(f.id);
    try {
      const res = await ep.fileBlob(f.id, download);
      const url = URL.createObjectURL(res.data);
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

function SupplierPicker({ value, onChange, suppliers, onAdd, busy }) {
  const { names: supplierCategories } = useSupplierCategories();
  const [search, setSearch] = useState("");
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState(EMPTY_SUPPLIER);
  const [err, setErr] = useState("");

  const active = suppliers.filter((s) => s.is_active !== false);
  const term = search.trim().toLowerCase();
  const shown = active
    .filter((s) => !term || [s.name, s.email, s.mobile_no, s.category].join(" ").toLowerCase().includes(term) || String(s.id) === String(value))
    .sort((a, b) => String(a.name).localeCompare(String(b.name)));
  const picked = suppliers.find((s) => String(s.id) === String(value));
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const save = async () => {
    setErr("");
    if (!form.name.trim() || !form.email.trim() || !form.category) {
      setErr("Name, email and category are required");
      return;
    }
    try {
      await onAdd(form);
      setForm(EMPTY_SUPPLIER);
      setAdding(false);
    } catch (e) {
      setErr(errMsg(e, "Could not add the supplier"));
    }
  };

  return (
    <div className="up-supplier">
      <label className="up-label">Supplier *</label>
      <div className="up-assign-row">
        <input className="up-select" placeholder="Search the Supplier Directory…" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select className="up-select" value={value || ""} onChange={(e) => onChange(e.target.value)} disabled={busy}>
          <option value="">Select a supplier…</option>
          {shown.map((s) => (
            <option key={s.id} value={s.id}>{s.name}{s.category ? ` · ${s.category}` : ""}</option>
          ))}
        </select>
        {onAdd && (
          <Button type="button" variant="secondary" onClick={() => setAdding((v) => !v)} disabled={busy}>
            <Plus size={15} /> New supplier
          </Button>
        )}
      </div>
      {picked && (
        <p className="up-hint">
          {[picked.email, picked.mobile_no, picked.address].filter(Boolean).join(" · ") || "No contact details in the directory"}
        </p>
      )}
      {adding && (
        <div className="up-return">
          <div className="up-grid">
            <Input label="Supplier name *" value={form.name} onChange={set("name")} />
            <Input label="Email *" type="email" value={form.email} onChange={set("email")} />
            <Input label="Phone" value={form.mobile_no} onChange={set("mobile_no")} />
            <div className="form-group">
              <label>Category *</label>
              <select value={form.category} onChange={set("category")}>
                <option value="">Select…</option>
                {supplierCategories.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
          </div>
          <TextArea label="Address" rows={2} value={form.address} onChange={set("address")} />
          {err && <p className="up-error">{err}</p>}
          <div className="up-actions">
            <Button type="button" variant="secondary" onClick={() => setAdding(false)} disabled={busy}>Cancel</Button>
            <Button type="button" onClick={save} disabled={busy}>Add to directory</Button>
          </div>
        </div>
      )}
    </div>
  );
}

function PriceTable({ items, prices, setPrices, required, vat }) {
  const rate = Number(vat) || 0;
  const net = items.reduce((sum, it) => sum + (Number(prices[it.request_item_id]) || 0) * Number(it.quantity), 0);
  return (
    <div className="up-price-wrap">
      <table className="up-price">
        <thead>
          <tr>
            <th>Item</th>
            <th className="num">Qty</th>
            <th className="num">Unit price (Rs.){required ? " *" : ""}</th>
            <th className="num">Total (Rs.)</th>
          </tr>
        </thead>
        <tbody>
          {items.map((it) => {
            const v = prices[it.request_item_id] ?? "";
            return (
              <tr key={it.request_item_id}>
                <td>{it.item_name}</td>
                <td className="num">{it.quantity}</td>
                <td className="num">
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={v}
                    required={required}
                    placeholder={required ? "" : "Optional"}
                    onChange={(e) => setPrices((p) => ({ ...p, [it.request_item_id]: e.target.value }))}
                  />
                </td>
                <td className="num">{v === "" ? "—" : (Number(v) * Number(it.quantity)).toFixed(2)}</td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr><td colSpan={3}>Total without VAT</td><td className="num">{net.toFixed(2)}</td></tr>
          <tr><td colSpan={3}>VAT {vat === "" || vat === null || vat === undefined ? "(not entered)" : `${rate}%`}</td><td className="num">{((net * rate) / 100).toFixed(2)}</td></tr>
          <tr className="strong"><td colSpan={3}>Total with VAT</td><td className="num">{(net * (1 + rate / 100)).toFixed(2)}</td></tr>
        </tfoot>
      </table>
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
  const [clerks, setClerks] = useState([]);
  const [clerkId, setClerkId] = useState("");
  const [poMode, setPoMode] = useState("self");
  const [suppliers, setSuppliers] = useState([]);
  const [prices, setPrices] = useState({});
  const [poPrices, setPoPrices] = useState({});
  const [voucherOpen, setVoucherOpen] = useState(false);

  const applies = request?.procurement_method === "URGENT_SQ" && URGENT_STATUSES.includes(request?.status);

  const load = async () => {
    try {
      const res = await ep.get(request.id);
      const d = res.data.data;
      const r = d.record || {};
      setData(d);
      setQuote({
        supplier_id: r.supplier_id ? String(r.supplier_id) : "",
        vat_percentage: r.vat_percentage ?? "",
        quotation_ref: r.quotation_ref || "",
        quotation_date: dateInput(r.quotation_date),
        quotation_amount: r.quotation_amount ?? "",
      });
      setDelivery({
        delivered_on: dateInput(r.delivered_on),
        delivery_note_ref: r.delivery_note_ref || "",
        delivery_remarks: r.delivery_remarks || "",
      });
      setPrices(priceMap(d.items));
      setPoPrices(priceMap(d.items));
      setPo({
        supplier_id: r.supplier_id ? String(r.supplier_id) : "",
        vat_percentage: r.vat_percentage ?? "",
        university_campus: r.po_campus || CAMPUSES[0],
        delivery_location: r.po_delivery_location || "",
        requesting_office: r.po_requesting_office || "",
        requesting_office_title: r.po_requesting_office_title || "",
        contact_phone: r.po_contact_phone || "",
        supply_days: r.po_supply_days ?? 30,
        delivery_deadline: dateInput(r.po_delivery_deadline) || dateInput(r.delivered_on) || new Date().toISOString().slice(0, 10),
        payment_terms: r.po_payment_terms || "30 days after delivery",
        notes: r.po_notes || "",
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

  const loadClerks = !!data?.permissions?.supply_branch && request?.status === "URGENT_SUBMITTED";
  useEffect(() => {
    if (!loadClerks) return;
    ep.clerks()
      .then((res) => {
        const list = res.data?.data || res.data;
        setClerks(Array.isArray(list) ? list : []);
      })
      .catch(() => setClerks([]));
  }, [loadClerks]);

  const needSuppliers =
    !!data && ((data.permissions?.requester_can_edit && request?.status === "APPROVED")
      || (data.permissions?.can_process_po && request?.status === "URGENT_SUBMITTED"));
  useEffect(() => {
    if (!needSuppliers) return;
    listSuppliers()
      .then((res) => {
        const list = res.data?.data || res.data;
        setSuppliers(Array.isArray(list) ? list : []);
      })
      .catch(() => setSuppliers([]));
  }, [needSuppliers]);

  if (!applies) return null;
  if (loading) return <Card className="urgent-panel"><div className="section-body-padded">Loading urgent purchase…</div></Card>;
  if (!data) return error ? <Alert type="error">{error}</Alert> : null;

  const r = data.record || {};
  const files = data.files || [];
  const canEdit = data.permissions?.requester_can_edit;
  const isSupply = data.permissions?.supply_branch;
  const isAssignedClerk = data.permissions?.assigned_clerk;
  const canProcess = data.permissions?.can_process_po;
  const hasQuote = !!r.quotation_recorded_at;
  const hasDelivery = !!r.delivery_recorded_at;
  const hasReceipt = !!r.receipt_confirmed_at;
  const assigned = !!r.assigned_clerk_id;
  const byKind = (k) => files.filter((f) => f.kind === k);
  const items = data.items || [];
  const canVoucher = data.permissions?.can_prepare_voucher;
  const poItems = Array.isArray(r.po_items) ? r.po_items : [];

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
    URGENT_SUBMITTED: assigned ? `With ${r.assigned_clerk_name || "clerk"} · PO pending` : "Waiting for purchase order",
    URGENT_PO_GENERATED: "Purchase order generated",
    COMPLETED: "Completed",
  }[request.status];

  const poForm = (
    <>
      <form
        className="up-form"
        onSubmit={async (e) => {
          e.preventDefault();
          const ok = await dialog.confirm(
            "A numbered purchase order will be created from these details and downloaded. It cannot be generated again for this request.",
            { title: "Generate purchase order?", confirmText: "Generate and download" },
          );
          if (!ok) return;
          run(async () => {
            await ep.generatePo(request.id, { ...po, items: priceList(poPrices) }, poFiles);
            saveBlob(await ep.poBlob(request.id), "Purchase-Order.xlsx");
          }, [setPoFiles]);
        }}
      >
        <SupplierPicker
          value={po.supplier_id}
          onChange={(v) => setPo((f) => ({ ...f, supplier_id: v }))}
          suppliers={suppliers}
          busy={busy}
        />
        <label className="up-label">Item prices</label>
        <PriceTable items={items} prices={poPrices} setPrices={setPoPrices} required vat={po.vat_percentage} />
        <div className="up-grid">
          <Input label="VAT % * (0 if not VAT registered)" type="number" min="0" max="100" step="0.01" value={po.vat_percentage} onChange={setP("vat_percentage")} required />
          <div className="form-group">
            <label>University campus *</label>
            <select value={po.university_campus} onChange={setP("university_campus")} required>
              {CAMPUSES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <Input label="Contact telephone" value={po.contact_phone} onChange={setP("contact_phone")} placeholder="e.g. 037-2283617" />
          <Input label="Requesting office / department *" value={po.requesting_office} onChange={setP("requesting_office")} required />
          <Input label="Advice to (office holder)" value={po.requesting_office_title} onChange={setP("requesting_office_title")} />
          <Input label="Supply within (days)" type="number" min="1" value={po.supply_days} onChange={setP("supply_days")} />
          <Input label="Delivery deadline *" type="date" value={po.delivery_deadline} onChange={setP("delivery_deadline")} required />
        </div>
        <Input label="Delivery location *" value={po.delivery_location} onChange={setP("delivery_location")} required />
        <Input label="Payment terms *" value={po.payment_terms} onChange={setP("payment_terms")} required />
        <TextArea label="Additional notes" rows={2} value={po.notes} onChange={setP("notes")} />
        <FilePicker label="Signed PO copy (optional)" files={poFiles} setFiles={setPoFiles} />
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
  );

  const assignedBox = (
    <div className="up-assign">
      <p className="up-assign-note">
        <UserCheck size={16} />
        <span>
          Assigned to <strong>{r.assigned_clerk_name}</strong> on {day(r.assigned_at)}
          {r.assigned_by_name ? ` by ${r.assigned_by_name}` : ""}. The clerk generates the PO and closes the request.
        </span>
      </p>
      <div className="up-assign-row">
        <select className="up-select" value={clerkId} onChange={(e) => setClerkId(e.target.value)} disabled={busy}>
          <option value="">Reassign to…</option>
          {clerks.filter((c) => Number(c.id) !== Number(r.assigned_clerk_id)).map((c) => (
            <option key={c.id} value={c.id}>{c.full_name}</option>
          ))}
        </select>
        <Button
          variant="secondary"
          disabled={busy || !clerkId}
          onClick={() => run(async () => {
            await ep.assignClerk(request.id, clerkId);
            setClerkId("");
          })}
        >
          Reassign
        </Button>
        <Button
          variant="secondary"
          disabled={busy}
          onClick={async () => {
            const ok = await dialog.confirm(
              `${r.assigned_clerk_name || "The clerk"} will no longer handle this request. Supply Branch will generate the PO.`,
              { title: "Take back from clerk?", confirmText: "Take back" },
            );
            if (ok) run(async () => {
              await ep.assignClerk(request.id, null);
              setPoMode("self");
            });
          }}
        >
          Take back
        </Button>
      </div>
    </div>
  );

  const modeTabs = (
    <div className="up-mode" role="tablist">
      <button
        type="button"
        role="tab"
        aria-selected={poMode === "self"}
        className={`up-mode-btn ${poMode === "self" ? "active" : ""}`}
        onClick={() => setPoMode("self")}
      >
        <strong>Generate PO myself</strong>
        <span>Supply Branch raises the PO and closes the request</span>
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={poMode === "clerk"}
        className={`up-mode-btn ${poMode === "clerk" ? "active" : ""}`}
        onClick={() => setPoMode("clerk")}
      >
        <strong>Assign to a clerk</strong>
        <span>A clerk continues this request, raises the PO and closes it</span>
      </button>
    </div>
  );

  const clerkPicker = (
    <div className="up-assign">
      <div className="up-assign-row">
        <select className="up-select" value={clerkId} onChange={(e) => setClerkId(e.target.value)} disabled={busy}>
          <option value="">Select a clerk…</option>
          {clerks.map((c) => (
            <option key={c.id} value={c.id}>{c.full_name}</option>
          ))}
        </select>
        <Button
          disabled={busy || !clerkId}
          onClick={() => run(async () => {
            await ep.assignClerk(request.id, clerkId);
            setClerkId("");
          })}
        >
          <UserCheck size={15} /> Assign clerk
        </Button>
      </div>
      {clerks.length === 0 && <span className="up-hint">No clerk accounts found.</span>}
    </div>
  );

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
            confirm you received the goods, then send everything to Supply Branch so they can generate the purchase order.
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
                run(() => ep.saveQuotation(request.id, { ...quote, items: priceList(prices) }, quoteFiles), [setQuoteFiles]);
              }}
            >
              <SupplierPicker
                value={quote.supplier_id}
                onChange={(v) => setQuote((q) => ({ ...q, supplier_id: v }))}
                suppliers={suppliers}
                busy={busy}
                onAdd={async (form) => {
                  const res = await ep.registerSupplier(request.id, form);
                  const created = res.data.data;
                  setSuppliers((list) => [created, ...list]);
                  setQuote((q) => ({ ...q, supplier_id: String(created.id) }));
                }}
              />
              <div className="up-grid">
                <Input label="Quotation reference" value={quote.quotation_ref} onChange={setQ("quotation_ref")} />
                <Input label="Quotation date" type="date" value={quote.quotation_date} onChange={setQ("quotation_date")} />
                <Input label="Quoted amount (Rs.) *" type="number" min="0" step="0.01" value={quote.quotation_amount} onChange={setQ("quotation_amount")} required />
                <Input label="VAT %" type="number" min="0" max="100" step="0.01" value={quote.vat_percentage} onChange={setQ("vat_percentage")} placeholder="Leave blank if not known" />
              </div>
              <label className="up-label">Item prices <span className="up-hint">(optional, fill in what the quotation shows)</span></label>
              <PriceTable items={items} prices={prices} setPrices={setPrices} vat={quote.vat_percentage} />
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
                <Row k="VAT" v={r.vat_percentage === null || r.vat_percentage === undefined ? "Not entered" : `${Number(r.vat_percentage)}%`} />
              </div>
              {!r.supplier_id && canEdit && (
                <p className="up-error">This supplier is not linked to the Supplier Directory. Edit the quotation and select it.</p>
              )}
              <div className="up-price-wrap">
                <table className="up-price">
                  <thead><tr><th>Item</th><th className="num">Qty</th><th className="num">Unit price (Rs.)</th></tr></thead>
                  <tbody>
                    {items.map((it) => (
                      <tr key={it.request_item_id}>
                        <td>{it.item_name}</td>
                        <td className="num">{it.quantity}</td>
                        <td className="num">{it.unit_price === null || it.unit_price === undefined ? "Not entered" : Number(it.unit_price).toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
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
              {hasReceipt && <p className="up-hint">Saving changes will clear your receipt confirmation. You will need to confirm again.</p>}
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

        {/* 3 · Confirm goods received */}
        <section className={`up-step ${hasReceipt ? "is-done" : hasDelivery ? "is-open" : "is-locked"}`}>
          <div className="up-step-head">
            <span className="up-num">{hasReceipt ? <CheckCircle2 size={18} /> : 3}</span>
            <h3>Confirm goods received</h3>
          </div>
          {hasReceipt ? (
            <p className="up-muted">
              Confirmed {day(r.receipt_confirmed_at)}{r.receipt_confirmed_by_name ? ` by ${r.receipt_confirmed_by_name}` : ""}.
            </p>
          ) : !hasDelivery ? (
            <p className="up-muted">Available after the delivery is saved.</p>
          ) : canEdit ? (
            <div className="up-actions start">
              <Button
                variant="success"
                disabled={busy || editDelivery}
                onClick={async () => {
                  const ok = await dialog.confirm(
                    `I confirm the goods from ${r.supplier_name || "the supplier"} were received in the correct quantity and condition.`,
                    { title: "Confirm goods received?", tone: "success", confirmText: "Confirm received" },
                  );
                  if (ok) run(() => ep.confirmReceipt(request.id));
                }}
              >
                <PackageCheck size={15} /> Confirm goods received
              </Button>
            </div>
          ) : (
            <p className="up-muted">Waiting for the requester to confirm the goods were received.</p>
          )}
        </section>

        {/* 4 · Send to Supply Branch */}
        <section className={`up-step ${r.submitted_at ? "is-done" : hasQuote && hasDelivery && hasReceipt ? "is-open" : "is-locked"}`}>
          <div className="up-step-head">
            <span className="up-num">{r.submitted_at ? <CheckCircle2 size={18} /> : 4}</span>
            <h3>Send to Supply Branch</h3>
          </div>
          {r.submitted_at ? (
            <p className="up-muted">Sent {day(r.submitted_at)}{r.submitted_by_name ? ` by ${r.submitted_by_name}` : ""}.</p>
          ) : canEdit ? (
            <div className="up-actions start">
              <Button
                disabled={busy || !hasQuote || !hasDelivery || !hasReceipt || editQuote || editDelivery}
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
              {hasQuote && hasDelivery && !hasReceipt && <span className="up-hint">Confirm the goods were received first.</span>}
            </div>
          ) : (
            <p className="up-muted">Not sent yet.</p>
          )}
        </section>

        {/* 5 · Purchase order */}
        <section className={`up-step ${r.po_generated_at ? "is-done" : request.status === "URGENT_SUBMITTED" ? "is-open" : "is-locked"}`}>
          <div className="up-step-head">
            <span className="up-num">{r.po_generated_at ? <CheckCircle2 size={18} /> : 5}</span>
            <h3>Purchase order</h3>
            <span className="up-owner">{assigned ? `Clerk · ${r.assigned_clerk_name || "Assigned"}` : "Supply Branch"}</span>
          </div>

          {r.po_generated_at ? (
            <>
              <div className="up-summary">
                <Row k="PO number" v={r.po_number} />
                <Row k="PO date" v={day(r.po_date)} />
                <Row k="Supplier" v={r.supplier_name} />
                <Row k="Amount (with VAT)" v={money(r.po_amount)} />
                <Row k="VAT" v={r.vat_percentage === null || r.vat_percentage === undefined ? "—" : `${Number(r.vat_percentage)}%`} />
                <Row k="Delivery location" v={r.po_delivery_location} />
                <Row k="Notes" v={r.po_notes} />
                <Row k="Generated by" v={r.po_generated_by_name} />
              </div>
              {poItems.length > 0 && (
                <div className="up-actions start">
                  <Button
                    variant="secondary"
                    disabled={busy}
                    onClick={() => run(async () => saveBlob(await ep.poBlob(request.id), "Purchase-Order.xlsx"))}
                  >
                    <FileSpreadsheet size={15} /> Download PO
                  </Button>
                </div>
              )}
              <FileList
                files={byKind("PO")}
                canRemove={canProcess && request.status === "URGENT_PO_GENERATED"}
                onRemove={removeFile}
              />
            </>
          ) : request.status === "URGENT_SUBMITTED" && (isSupply || isAssignedClerk) ? (
            isSupply && assigned && !isAssignedClerk ? (
              assignedBox
            ) : isSupply && !assigned ? (
              <>
                {modeTabs}
                {poMode === "clerk" ? clerkPicker : poForm}
              </>
            ) : (
              poForm
            )
          ) : (
            <p className="up-muted">
              {request.status === "URGENT_SUBMITTED"
                ? assigned
                  ? `${r.assigned_clerk_name || "The assigned clerk"} is preparing the purchase order.`
                  : "Supply Branch is preparing the purchase order."
                : "Supply Branch generates the PO after the request is sent."}
            </p>
          )}
        </section>

        {/* 6 · Payment voucher */}
        <section className={`up-step ${r.voucher_id ? "is-done" : r.po_generated_at && poItems.length ? "is-open" : "is-locked"}`}>
          <div className="up-step-head">
            <span className="up-num">{r.voucher_id ? <CheckCircle2 size={18} /> : 6}</span>
            <h3>Payment voucher</h3>
            <span className="up-owner">Manage Assistant</span>
          </div>
          {r.voucher_id ? (
            <>
              <div className="up-summary">
                <Row k="Voucher" v={`${r.voucher_type} - ${r.voucher_no}`} />
                <Row k="Financial year" v={r.voucher_year} />
                <Row k="Net payable" v={money(r.voucher_net_payable)} />
                <Row k="Prepared on" v={day(r.voucher_created_at)} />
              </div>
              <div className="up-actions start">
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={() => run(async () => saveBlob(await ep.voucherBlob(r.voucher_id), "Payment-Voucher.xlsx"))}
                >
                  <FileSpreadsheet size={15} /> Download voucher
                </Button>
              </div>
            </>
          ) : !r.po_generated_at || !poItems.length ? (
            <p className="up-muted">Available after the purchase order is generated.</p>
          ) : canVoucher ? (
            <div className="up-actions start">
              <Button onClick={() => setVoucherOpen(true)} disabled={busy}>
                <Receipt size={15} /> Prepare payment voucher
              </Button>
            </div>
          ) : (
            <p className="up-muted">The Manage Assistant prepares the payment voucher.</p>
          )}
        </section>

        {voucherOpen && (
          <VoucherModal
            po={{ poId: null, poNumber: r.po_number, supplierName: r.supplier_name }}
            draftUrl={ep.voucherDraftUrl(request.id)}
            submitUrl={ep.voucherSubmitUrl(request.id)}
            onClose={() => setVoucherOpen(false)}
            onCreated={() => {
              setVoucherOpen(false);
              load();
            }}
          />
        )}

        {request.status === "URGENT_PO_GENERATED" && canProcess && (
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
