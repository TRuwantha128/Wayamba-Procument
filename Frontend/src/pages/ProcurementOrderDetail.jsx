import { useState, useEffect, useMemo } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  ArrowLeft, Receipt, Loader2, Landmark, Building2, MapPin, CalendarClock,
  Phone, Wallet, StickyNote, Info, FileSpreadsheet, AlertTriangle, RefreshCcw,
} from "lucide-react";
import api from "../api/client";
import Alert from "../components/Alert";
import { dialog } from "../utils/dialog";
import "./TecEvaluation.css";
import "./Committee.css";

const CAMPUSES = ["Kuliyapitiya", "Makandura"];

const money = (v) =>
  `Rs. ${Number(v || 0).toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const fmtDate = (v) =>
  v ? new Date(v).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "—";

const todayPlus = (days) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
};

export default function ProcurementOrderDetail() {
  const { jobId } = useParams();
  const navigate = useNavigate();

  const [job, setJob] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [generating, setGenerating] = useState(false);
  const [touched, setTouched] = useState(false);

  const [form, setForm] = useState({
    universityCampus: CAMPUSES[0],
    deliveryLocation: "",
    requestingOffice: "",
    requestingOfficeTitle: "",
    contactPhone: "",
    supplyDays: 30,
    deliveryDeadline: todayPlus(30),
    paymentTerms: "30 days after delivery",
    notes: "",
  });

  useEffect(() => {
    (async () => {
      try {
        const res = await api.get(`/committee-reports/jobs/${jobId}`);
        setJob(res.data.data);
      } catch (err) {
        setError(err.response?.data?.message || "Failed to load job details");
      } finally {
        setLoading(false);
      }
    })();
  }, [jobId]);

  const set = (name) => (e) =>
    setForm((f) => ({ ...f, [name]: e.target.value }));

  const rd = job?.reportData || {};
  const lines = rd.recommendedSuppliers || [];

  // One Purchase Order is raised per supplier, so show the assistant exactly
  // what is about to be created rather than one flat list.
  const orders = useMemo(() => {
    const map = new Map();
    for (const l of lines) {
      const key = l.supplierId;
      if (!map.has(key)) {
        map.set(key, { supplierId: key, supplierName: l.supplierName, items: [], vatRate: 0 });
      }
      const group = map.get(key);
      group.items.push(l);
      const rate = l.vatReceived ? parseFloat(l.vatPercentage || 0) : 0;
      if (Number.isFinite(rate) && rate > group.vatRate) group.vatRate = rate;
    }
    return [...map.values()].map((g) => {
      const net = g.items.reduce((sum, i) => sum + Number(i.totalPrice || 0), 0);
      const vat = net * (g.vatRate / 100);
      return { ...g, net, vat, gross: net + vat };
    });
  }, [lines]);

  const grandNet = orders.reduce((s, o) => s + o.net, 0);
  const grandVat = orders.reduce((s, o) => s + o.vat, 0);
  const alreadyRaised = job?.status === "PO_GENERATED";

  const missing = [
    !form.universityCampus && "campus",
    !form.deliveryLocation.trim() && "delivery location",
    !form.requestingOffice.trim() && "requesting office",
    !form.deliveryDeadline && "delivery deadline",
    !form.paymentTerms.trim() && "payment terms",
  ].filter(Boolean);

  const handleGenerate = async () => {
    setTouched(true);
    if (missing.length > 0) {
      setError(`Still needed: ${missing.join(", ")}`);
      return;
    }

    const ok = await dialog.confirm(
      `${orders.length} Purchase Order${orders.length !== 1 ? "s" : ""} will be created for job ${job.jobNumber}, one for each supplier, totalling ${money(grandNet + grandVat)} including VAT. The orders are numbered and recorded, so they cannot be generated again for this job.`,
      {
        title: `Generate ${orders.length} Purchase Order${orders.length !== 1 ? "s" : ""}?`,
        tone: "warning",
        confirmText: "Generate and download",
      }
    );
    if (!ok) return;

    setGenerating(true);
    setError("");
    try {
      await api.post(`/committee-reports/jobs/${jobId}/generate-po`, {
        ...form,
        supplyDays: Number(form.supplyDays) || 30,
      });

      const dl = await api.get(`/committee-reports/jobs/${jobId}/download-po`, { responseType: "blob" });
      const url = window.URL.createObjectURL(
        new Blob([dl.data], {
          type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        })
      );
      const a = document.createElement("a");
      a.href = url;
      a.download = `Purchase-Orders-${String(job.jobNumber).replace(/[^\w-]+/g, "_")}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);

      setSuccess("Purchase Orders generated and downloaded. Taking you back to the list…");
      setTimeout(() => navigate("/procurement-orders"), 2200);
    } catch (err) {
      setError(err.response?.data?.message || "Failed to generate the Purchase Orders");
    } finally {
      setGenerating(false);
    }
  };

  if (loading) {
    return <div className="tev-page"><div className="tev-loading"><Loader2 size={18} className="tev-spin" /> Loading job…</div></div>;
  }

  if (!job) {
    return <div className="tev-page"><Alert type="error">Job not found.</Alert></div>;
  }

  const isRepeat = job.committeeType === "REPEAT";

  return (
    <div className="tev-page">
      <button type="button" className="cmt-back" onClick={() => navigate("/procurement-orders")}>
        <ArrowLeft size={14} /> Procurement Orders
      </button>

      <div className="tev-hero">
        <div className="tev-hero-icon"><Receipt size={26} /></div>
        <div className="tev-hero-main">
          <h1>Generate Purchase Order — {job.jobNumber}</h1>
          <p>{orders.length} order{orders.length !== 1 ? "s" : ""} will be raised, one for each recommended supplier</p>
          <div className="tev-hero-tags">
            <span className="tev-pill">{job.procurementMethod === "RO" ? "Repeat order" : job.procurementMethod || "—"}</span>
            <span className={`tev-pill ${isRepeat ? "hero-gray" : job.committeeType === "MAJOR" ? "hero-purple" : "hero-blue"}`}>
              {isRepeat ? <><RefreshCcw size={11} /> No committee needed</> : <><Landmark size={11} /> {job.committeeType} Committee</>}
            </span>
            <span className="tev-pill hero-green">Approved {fmtDate(job.decidedAt)}</span>
          </div>
        </div>
      </div>

      {error && <Alert type="error" onClose={() => setError("")}>{error}</Alert>}
      {success && <Alert type="success">{success}</Alert>}

      {alreadyRaised && (
        <div className="tev-banner blue">
          <Info size={20} />
          <div className="tev-banner-body">
            <h3>The Purchase Orders for this job are already raised</h3>
            <p>Open the delivery page to send the orders to suppliers, record deliveries and download the documents.</p>
            <div className="tev-banner-actions">
              <button type="button" className="tev-btn tev-btn-primary" onClick={() => navigate(`/procurement-orders/${jobId}/delivery`)}>
                Delivery &amp; documents
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── What was approved ── */}
      <div className="tev-card">
        <div className="cmt-card-head-dark">
          <Landmark size={18} />
          <div>
            <h2>Approved by the committee</h2>
            <p>The decision these Purchase Orders are raised against</p>
          </div>
        </div>
        <div className="tev-card-body cmt-tec-body">
          <div className="cmt-facts">
            {[
              ["Job number", job.jobNumber],
              ["Procurement method", job.procurementMethod === "RO" ? "Repeat order" : job.procurementMethod || "—"],
              ["Committee", isRepeat ? "Not required — repeat order" : `${job.committeeType} Committee`],
              ["Approved by", job.decidedBy || "—"],
              ["Approved on", fmtDate(job.decidedAt)],
              ["Supply Branch officer", rd.requesterName || "—"],
            ].map(([label, value]) => (
              <div key={label}>
                <div className="cmt-fact-label">{label}</div>
                <div className="cmt-fact-value">{value}</div>
              </div>
            ))}
          </div>
          {job.decisionNotes && (
            <div className="cmt-member-notes" style={{ marginTop: "1rem" }}>
              <strong>Committee notes:</strong> {job.decisionNotes}
            </div>
          )}
        </div>
      </div>

      {/* ── One card per supplier: exactly the orders that will be created ── */}
      {orders.map((o, idx) => (
        <div className="tev-card" key={o.supplierId}>
          <div className="tev-card-head">
            <div>
              <h2 className="tev-card-title"><Building2 size={18} /> Order {idx + 1} of {orders.length} — {o.supplierName}</h2>
              <p className="tev-card-sub">
                {o.vatRate > 0
                  ? `VAT registered — ${o.vatRate}% VAT is added to this order`
                  : "Not registered for VAT — no VAT is added to this order"}
              </p>
            </div>
            <span className={`tev-pill ${o.vatRate > 0 ? "blue" : "gray"}`}>
              {o.vatRate > 0 ? `${o.vatRate}% VAT` : "No VAT"}
            </span>
          </div>
          <div className="tev-table-wrap">
            <table className="tev-table">
              <thead>
                <tr>
                  <th>Item no.</th>
                  <th>Description of articles</th>
                  <th className="tev-num">Qty</th>
                  <th className="tev-num">Rate (Rs.)</th>
                  <th className="tev-num">Total without VAT</th>
                </tr>
              </thead>
              <tbody>
                {o.items.map((it, i) => (
                  <tr key={i}>
                    <td>{i + 1}</td>
                    <td><strong>{it.itemName}</strong></td>
                    <td className="tev-num">{it.quantity}</td>
                    <td className="tev-num">{money(it.unitPrice)}</td>
                    <td className="tev-num"><strong>{money(it.totalPrice)}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="cmt-total">
            <span className="cmt-total-label">
              {money(o.net)} + {o.vatRate > 0 ? `${o.vatRate}% VAT ${money(o.vat)}` : "no VAT"}
            </span>
            <span className="cmt-total-value">{money(o.gross)}</span>
          </div>
        </div>
      ))}

      {orders.length > 1 && (
        <div className="tev-banner green">
          <FileSpreadsheet size={20} />
          <div className="tev-banner-body">
            <h3>Total across all {orders.length} orders</h3>
            <p>
              {money(grandNet)} before VAT, {money(grandVat)} VAT, {money(grandNet + grandVat)} in total.
              Each supplier gets their own numbered Purchase Order on its own sheet.
            </p>
          </div>
        </div>
      )}

      {/* ── PO details ── */}
      {!alreadyRaised && (
        <div className="tev-card">
          <div className="tev-card-head">
            <div>
              <h2 className="tev-card-title"><Receipt size={18} /> Purchase Order details</h2>
              <p className="tev-card-sub">These go onto every order printed for this job</p>
            </div>
          </div>
          <div className="tev-card-body">
            <div className="cmt-form-grid">
              <div className="cmt-field">
                <label>University campus <em>*</em></label>
                <select
                  className="tev-input"
                  value={form.universityCampus}
                  onChange={set("universityCampus")}
                >
                  {CAMPUSES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
                <small>Sets the Bursar's address and the university line on the order.</small>
              </div>

              <div className="cmt-field">
                <label><Phone size={12} /> Contact telephone</label>
                <input
                  className="tev-input"
                  placeholder="e.g. 037-2283617"
                  value={form.contactPhone}
                  onChange={set("contactPhone")}
                />
                <small>Printed beside the signatures so the supplier can call about the order.</small>
              </div>

              <div className="cmt-field cmt-field-full">
                <label><MapPin size={12} /> Delivery location <em>*</em></label>
                <input
                  className={`tev-input ${touched && !form.deliveryLocation.trim() ? "invalid" : ""}`}
                  placeholder="e.g. Department of Computing and Information Systems, Faculty of Applied Sciences"
                  value={form.deliveryLocation}
                  onChange={set("deliveryLocation")}
                />
              </div>

              <div className="cmt-field">
                <label><Building2 size={12} /> Requesting office / department <em>*</em></label>
                <input
                  className={`tev-input ${touched && !form.requestingOffice.trim() ? "invalid" : ""}`}
                  placeholder="e.g. Faculty of Applied Sciences"
                  value={form.requestingOffice}
                  onChange={set("requestingOffice")}
                />
              </div>

              <div className="cmt-field">
                <label>Advice to (office holder)</label>
                <input
                  className="tev-input"
                  placeholder="e.g. Director, B.Sc. External Degree, Faculty of Agriculture"
                  value={form.requestingOfficeTitle}
                  onChange={set("requestingOfficeTitle")}
                />
                <small>The line the supplier addresses the goods and advice to.</small>
              </div>

              <div className="cmt-field">
                <label>Supply within (days)</label>
                <input
                  className="tev-input"
                  type="number"
                  min="1"
                  value={form.supplyDays}
                  onChange={set("supplyDays")}
                />
                <small>Printed as Note 01 on the order.</small>
              </div>

              <div className="cmt-field">
                <label><CalendarClock size={12} /> Delivery deadline <em>*</em></label>
                <input
                  className={`tev-input ${touched && !form.deliveryDeadline ? "invalid" : ""}`}
                  type="date"
                  value={form.deliveryDeadline}
                  onChange={set("deliveryDeadline")}
                />
              </div>

              <div className="cmt-field cmt-field-full">
                <label><Wallet size={12} /> Payment terms <em>*</em></label>
                <input
                  className={`tev-input ${touched && !form.paymentTerms.trim() ? "invalid" : ""}`}
                  placeholder="e.g. 30 days after delivery"
                  value={form.paymentTerms}
                  onChange={set("paymentTerms")}
                />
              </div>

              <div className="cmt-field cmt-field-full">
                <label><StickyNote size={12} /> Additional notes</label>
                <textarea
                  className="tev-textarea"
                  rows={3}
                  placeholder="Anything the supplier needs to know — warranty, installation, packaging…"
                  value={form.notes}
                  onChange={set("notes")}
                />
              </div>
            </div>

            {touched && missing.length > 0 && (
              <p className="cmt-hint" style={{ color: "var(--r-tx)" }}>
                <AlertTriangle size={12} style={{ verticalAlign: "-2px" }} /> Still needed: {missing.join(", ")}
              </p>
            )}

            <div style={{ marginTop: "1.25rem", display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
              <button type="button" className="tev-btn tev-btn-primary" onClick={handleGenerate} disabled={generating}>
                {generating ? <Loader2 size={15} className="tev-spin" /> : <Receipt size={15} />}
                {generating ? "Generating…" : `Generate ${orders.length} Purchase Order${orders.length !== 1 ? "s" : ""}`}
              </button>
              <button type="button" className="tev-btn tev-btn-outline" onClick={() => navigate("/procurement-orders")} disabled={generating}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
