import { useState, useEffect } from "react";
import api from "../api/client";
import Alert from "../components/Alert";
import universityLogo from "../assets/1.jpeg";
import "./QuotationLetterStage.css";

export default function QuotationLetterStage({ selectedJob, selectedSupplierIds, suppliers }) {
  const [showPreview, setShowPreview] = useState(false);
  const [letterData, setLetterData] = useState({
    quotationDeadline: "",
    requestedDeliveryDate: "",
    additionalNotes: "",
  });
  const [emailRecipients] = useState(
    suppliers.filter(s => selectedSupplierIds.includes(s.id))
  );
  const [sendingEmail, setSendingEmail] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    if (showPreview) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => { document.body.style.overflow = ""; };
  }, [showPreview]);

  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") setShowPreview(false); };
    if (showPreview) window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showPreview]);

  const getSelectedSuppliers = () => suppliers.filter(s => selectedSupplierIds.includes(s.id));

  const formatDate = (dateString) => {
    if (!dateString) return "";
    return new Date(dateString).toLocaleDateString("en-GB", {
      year: "numeric", month: "long", day: "numeric",
    });
  };

  const handleFieldChange = (e) => {
    const { name, value } = e.target;
    setLetterData(prev => ({ ...prev, [name]: value }));
  };

  const handlePreviewClick = () => {
    if (!letterData.quotationDeadline) {
      setError("Please set quotation deadline before previewing");
      return;
    }
    setError("");
    setShowPreview(true);
  };

  const getPrintStyles = () => `
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: 'Times New Roman', Times, serif;
      color: #111; background: white;
      padding: 48px 56px; font-size: 13pt; line-height: 1.7;
    }
    .letter-header-block {
      display: flex; flex-direction: column; align-items: center;
      text-align: center; padding-bottom: 14px;
      border-bottom: 2px solid #1a3a6e; margin-bottom: 6px;
    }
    .letter-header-block img { width: 80px; height: 80px; object-fit: contain; margin-bottom: 8px; }
    .uni-name { font-size: 16pt; font-weight: 700; color: #1a3a6e; letter-spacing: 0.4px; }
    .uni-sub { font-size: 10pt; color: #555; margin-top: 4px; }
    .header-underline { border: none; border-top: 1px solid #1a3a6e; margin-bottom: 20px; }
    .ref-date { display: flex; justify-content: space-between; margin-bottom: 22px; font-size: 11pt; }
    .to-block { margin-bottom: 16px; font-size: 11pt; line-height: 1.6; }
    .subject-block { margin-bottom: 18px; }
    .subject-text { font-size: 12pt; font-weight: 700; color: #1a3a6e; text-transform: uppercase; letter-spacing: 0.5px; }
    .salutation { margin-bottom: 12px; font-size: 12pt; }
    .body-para { margin-bottom: 14px; text-align: justify; font-size: 12pt; }
    .info-box { border: 1px solid #b0b8cc; border-radius: 4px; margin: 18px 0; overflow: hidden; }
    .info-box-title { background: #1a3a6e; color: white; font-size: 10pt; font-weight: 700; letter-spacing: 0.8px; text-transform: uppercase; padding: 6px 12px; }
    .info-grid { display: grid; grid-template-columns: 200px 1fr; }
    .info-grid .ig-label { padding: 7px 12px; font-weight: 700; font-size: 11pt; border-bottom: 1px solid #dde; background: #f3f5f9; color: #1a3a6e; }
    .info-grid .ig-value { padding: 7px 12px; font-size: 11pt; border-bottom: 1px solid #dde; border-left: 1px solid #dde; }
    .deadline-value { color: #c0392b; font-weight: 700; }
    .items-table { width: 100%; border-collapse: collapse; font-size: 11pt; }
    .items-table th { background: #1a3a6e; color: white; padding: 8px 10px; text-align: left; font-weight: 700; font-size: 10pt; }
    .items-table td { padding: 7px 10px; border-bottom: 1px solid #dde; vertical-align: top; }
    .items-table tbody tr:nth-child(even) td { background: #f5f7fb; }
    .items-table .total-row td { background: #e8edf5 !important; font-weight: 700; border-top: 2px solid #1a3a6e; }
    .contact-inner { padding: 12px 16px; background: #f3f5f9; font-size: 11pt; line-height: 1.8; }
    .contact-inner strong { display: block; color: #1a3a6e; font-size: 11pt; margin-bottom: 2px; }
    .notes-inner { padding: 12px 16px; font-style: italic; font-size: 11pt; }
    .closing-block { margin-top: 24px; font-size: 12pt; }
    .closing-block p { margin-bottom: 10px; }
    .sig-block { margin-top: 40px; font-size: 12pt; line-height: 1.8; }
    .sig-line { margin-top: 4px; border-bottom: 1.5px solid #333; width: 240px; height: 50px; margin-bottom: 6px; }
    @page { margin: 0; size: A4; }
    @media print { body { padding: 28px 36px; } }
  `;

  const buildLetterHTML = (logoDataUrl) => {
    const selectedSuppliersList = getSelectedSuppliers();
    const items = selectedJob.items || [];
    const totalQty = items.reduce((s, i) => s + (Number(i.quantity) || 0), 0);

    const itemRows = items.map((item, idx) => `
      <tr>
        <td style="text-align:center">${idx + 1}</td>
        <td>${item.item_name || "—"}</td>
        <td style="text-align:center">${item.quantity ?? "—"}</td>
        <td>${item.technical_specifications || "—"}</td>
      </tr>
    `).join("");

    return `
      <div class="letter-header-block">
        ${logoDataUrl ? `<img src="${logoDataUrl}" alt="University Logo" />` : ""}
        <div>
          <div class="uni-name">WAYAMBA UNIVERSITY OF SRI LANKA</div>
          <div class="uni-sub">Procurement Department &mdash; Supply Branch</div>
        </div>
      </div>
      <hr class="header-underline" />
      <div class="ref-date">
        <span><strong>Ref:</strong> ${selectedJob.job_number}</span>
        <span><strong>Date:</strong> ${formatDate(new Date().toISOString())}</span>
      </div>
      <div class="to-block">
        <strong>To:</strong><br/>
        ${selectedSuppliersList.map(s => `${s.name} &lt;${s.email}&gt;`).join("<br/>") || "Selected Supplier(s)"}
      </div>
      <div class="subject-block">
        <strong>Subject: </strong>
        <span class="subject-text">Quotation Request &mdash; ${selectedJob.job_number} (${selectedJob.procurement_method || "Open Tender"})</span>
      </div>
      <p class="salutation">Dear Sir / Madam,</p>
      <p class="body-para">We kindly request you to submit a quotation for the supply of the items listed below, in accordance with the procurement requirements of Wayamba University of Sri Lanka.</p>
      <div class="info-box">
        <div class="info-box-title">1. Job Details</div>
        <div class="info-grid">
          <div class="ig-label">Job Number</div><div class="ig-value">${selectedJob.job_number}</div>
          <div class="ig-label">Procurement Method</div><div class="ig-value">${selectedJob.procurement_method || "Open Tender"}</div>
          <div class="ig-label">Department</div><div class="ig-value">${items[0]?.department || "—"}</div>
        </div>
      </div>
      <div class="info-box">
        <div class="info-box-title">2. Items &amp; Technical Specifications</div>
        <table class="items-table">
          <thead>
            <tr>
              <th style="width:40px">#</th>
              <th>Item Description</th>
              <th style="width:80px;text-align:center">Qty</th>
              <th>Technical Specifications</th>
            </tr>
          </thead>
          <tbody>
            ${itemRows}
            <tr class="total-row">
              <td colspan="2">Total Quantity</td>
              <td style="text-align:center">${totalQty}</td>
              <td></td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="info-box">
        <div class="info-box-title">3. Submission Deadline</div>
        <div class="info-grid">
          <div class="ig-label">Quotation Deadline</div>
          <div class="ig-value deadline-value">${formatDate(letterData.quotationDeadline)}</div>
          ${letterData.requestedDeliveryDate ? `
          <div class="ig-label">Requested Delivery</div>
          <div class="ig-value">${formatDate(letterData.requestedDeliveryDate)}</div>` : ""}
        </div>
      </div>
      <div class="info-box">
        <div class="info-box-title">4. Contact Information</div>
        <div class="contact-inner">
          <strong>Supply Branch &mdash; Procurement Department</strong>
          Wayamba University of Sri Lanka<br/>
          Kuliyapitiya, Sri Lanka<br/>
          Tel: +94 37 228 1000
        </div>
      </div>
      ${letterData.additionalNotes ? `
      <div class="info-box">
        <div class="info-box-title">5. Additional Instructions</div>
        <div class="notes-inner">${letterData.additionalNotes}</div>
      </div>` : ""}
      <div class="closing-block">
        <p>Please ensure your quotation is submitted before the deadline stated above. Quotations received after the deadline will not be considered.</p>
        <p>We look forward to your favourable response.</p>
      </div>
      <div class="sig-block">
        Yours faithfully,<br/><br/><br/>
        <div class="sig-line"></div>
        <div><strong>Director / Deputy Registrar</strong></div>
        <div>Procurement Department</div>
        <div>Wayamba University of Sri Lanka</div>
      </div>
    `;
  };

  const handlePrintPDF = () => {
    setGenerating(true);
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      canvas.getContext("2d").drawImage(img, 0, 0);
      openPrint(canvas.toDataURL("image/jpeg"));
    };
    img.onerror = () => openPrint(null);
    img.src = universityLogo;
  };

  const openPrint = (logoDataUrl) => {
    const printWindow = window.open("", "_blank", "width=960,height=800");
    if (!printWindow) {
      alert("Pop-up blocked. Please allow pop-ups for this site and try again.");
      setGenerating(false);
      return;
    }
    printWindow.document.write(`<!DOCTYPE html><html><head>
      <title>Quotation Request — ${selectedJob.job_number}</title>
      <style>${getPrintStyles()}</style>
    </head><body>${buildLetterHTML(logoDataUrl)}</body></html>`);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => { printWindow.print(); setGenerating(false); }, 600);
  };

  const handleSendEmails = async () => {
    if (emailRecipients.length === 0) { setError("No suppliers selected for email"); return; }
    setSendingEmail(true);
    setError("");
    try {
      // First save suppliers to job_suppliers table
      await api.post(`/procurement/jobs/${selectedJob.id}/select-suppliers`, {
        supplierIds: selectedSupplierIds,
      });

      // Then generate letters (this sets status to IN_PROCUREMENT)
      await api.post(`/procurement/jobs/${selectedJob.id}/generate-letters`, {
        submissionDeadline: letterData.quotationDeadline,
        requestedDeliveryDate: letterData.requestedDeliveryDate,
        additionalNotes: letterData.additionalNotes,
        supplierIds: emailRecipients.map(s => s.id),
      });

      setSuccess(`Quotation letters sent to ${emailRecipients.length} supplier(s)`);
      setShowPreview(false);
    } catch (err) {
      setError(err.response?.data?.message || "Failed to send emails");
    } finally {
      setSendingEmail(false);
    }
  };

  const items = selectedJob.items || [];
  const totalQty = items.reduce((s, i) => s + (Number(i.quantity) || 0), 0);
  const selectedSuppliersList = getSelectedSuppliers();
  const minDeadlineDate = new Date();
  minDeadlineDate.setDate(minDeadlineDate.getDate() + 7);

const handleSubmit = async () => {
  if (!letterData.quotationDeadline) {
    setError("Please set quotation deadline before submitting");
    return;
  }
  if (emailRecipients.length === 0) {
    setError("No suppliers selected for email");
    return;
  }
  setSendingEmail(true);
  setError("");
  try {
    await api.post(`/procurement/jobs/${selectedJob.id}/select-suppliers`, {
      supplierIds: selectedSupplierIds,
    });

    await api.post(`/procurement/jobs/${selectedJob.id}/generate-letters`, {
      submissionDeadline: letterData.quotationDeadline,
      requestedDeliveryDate: letterData.requestedDeliveryDate,
      additionalNotes: letterData.additionalNotes,
      supplierIds: emailRecipients.map(s => s.id),
    });

    // Auto open print
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      canvas.getContext("2d").drawImage(img, 0, 0);
      openPrint(canvas.toDataURL("image/jpeg"));
    };
    img.onerror = () => openPrint(null);
    img.src = universityLogo;

    // Reload page to refresh job status
    setTimeout(() => {
      window.location.reload();
    }, 800);

  } catch (err) {
    setError(err.response?.data?.message || "Failed to send emails");
    setSendingEmail(false);
  }
};

  return (
    <div className="quotation-stage">

      {error && <Alert type="error" onClose={() => setError("")}>{error}</Alert>}
      {success && <Alert type="success" onClose={() => setSuccess("")}>{success}</Alert>}

      <div className="ql-form">
        <div className="ql-form-grid">
          <div className="ql-form-group">
            <label htmlFor="quotationDeadline">
              Quotation Submission Deadline *
              <span className="ql-hint">Min 7 days from today</span>
            </label>
            <input
              id="quotationDeadline" type="date" name="quotationDeadline"
              value={letterData.quotationDeadline} onChange={handleFieldChange}
              min={minDeadlineDate.toISOString().split("T")[0]} required
            />
          </div>
          <div className="ql-form-group">
            <label htmlFor="requestedDeliveryDate">
              Requested Delivery Date
              <span className="ql-hint">Optional</span>
            </label>
            <input
              id="requestedDeliveryDate" type="date" name="requestedDeliveryDate"
              value={letterData.requestedDeliveryDate} onChange={handleFieldChange}
            />
          </div>
        </div>
        <div className="ql-form-group">
          <label htmlFor="additionalNotes">
            Additional Notes
            <span className="ql-hint">Optional</span>
          </label>
          <textarea
            id="additionalNotes" name="additionalNotes"
            value={letterData.additionalNotes} onChange={handleFieldChange}
            rows="3" placeholder="E.g., Delivery location, special handling instructions..."
          />
        </div>

        <div className="ql-form-actions">
  <button className="ql-btn-preview" onClick={handlePreviewClick}>
    📄 Preview Letter
  </button>
  <button
    className="ql-btn-submit"
    onClick={handleSubmit}
    disabled={sendingEmail || !letterData.quotationDeadline}
  >
    {sendingEmail ? "Submitting..." : "✉️ Submit & Send to Suppliers"}
  </button>
</div>
      </div>

      {showPreview && (
        <div className="ql-modal-overlay" onClick={(e) => { if (e.target === e.currentTarget) setShowPreview(false); }}>
          <div className="ql-modal">

            <div className="ql-modal-topbar">
              <div className="ql-modal-topbar-left">
                <span className="ql-modal-title">Quotation Letter Preview</span>
                <span className="ql-modal-ref">{selectedJob.job_number}</span>
              </div>
              <div className="ql-modal-topbar-right">
                <button className="ql-modal-print-btn" onClick={handlePrintPDF} disabled={generating}>
                  {generating ? "⏳ Opening..." : "🖨️ Print / Save PDF"}
                </button>
                <button
                  className="ql-modal-send-btn"
                  onClick={handleSendEmails}
                  disabled={sendingEmail || emailRecipients.length === 0}
                >
                  {sendingEmail ? "Sending..." : `✉️ Send to ${emailRecipients.length} Supplier(s)`}
                </button>
                <button className="ql-modal-close-btn" onClick={() => setShowPreview(false)} title="Close (Esc)">✕</button>
              </div>
            </div>

            <div className="ql-modal-body">
              <div className="ql-page">

                <div className="ql-header">
                  <img src={universityLogo} alt="University Logo" className="ql-logo" />
                  <div className="ql-header-text">
                    <h1>WAYAMBA UNIVERSITY OF SRI LANKA</h1>
                    <p>Procurement Department — Supply Branch</p>
                  </div>
                </div>
                <hr className="ql-header-line" />

                <div className="ql-ref-date">
                  <span><strong>Ref:</strong> {selectedJob.job_number}</span>
                  <span><strong>Date:</strong> {formatDate(new Date().toISOString())}</span>
                </div>

                <div className="ql-to-block">
                  <strong>To:</strong><br />
                  {selectedSuppliersList.map(s => (
                    <span key={s.id}>{s.name} &lt;{s.email}&gt;<br /></span>
                  ))}
                </div>

                <div className="ql-subject-block">
                  <strong>Subject: </strong>
                  <span className="ql-subject-text">
                    Quotation Request — {selectedJob.job_number} ({selectedJob.procurement_method || "Open Tender"})
                  </span>
                </div>

                <p className="ql-salutation">Dear Sir / Madam,</p>
                <p className="ql-body-para">
                  We kindly request you to submit a quotation for the supply of the items listed below,
                  in accordance with the procurement requirements of Wayamba University of Sri Lanka.
                </p>

                <div className="ql-section">
                  <div className="ql-section-title">1. Job Details</div>
                  <table className="ql-info-table">
                    <tbody>
                      <tr><td className="ql-info-label">Job Number</td><td>{selectedJob.job_number}</td></tr>
                      <tr><td className="ql-info-label">Procurement Method</td><td>{selectedJob.procurement_method || "Open Tender"}</td></tr>
                      <tr><td className="ql-info-label">Department</td><td>{items[0]?.department || "—"}</td></tr>
                    </tbody>
                  </table>
                </div>

                <div className="ql-section">
                  <div className="ql-section-title">2. Items &amp; Technical Specifications</div>
                  <table className="ql-items-table">
                    <thead>
                      <tr>
                        <th style={{ width: "40px" }}>#</th>
                        <th>Item Description</th>
                        <th style={{ width: "70px", textAlign: "center" }}>Qty</th>
                        <th>Technical Specifications</th>
                      </tr>
                    </thead>
                    <tbody>
                      {items.map((item, idx) => (
                        <tr key={idx}>
                          <td style={{ textAlign: "center" }}>{idx + 1}</td>
                          <td>{item.item_name}</td>
                          <td style={{ textAlign: "center" }}>{item.quantity ?? "—"}</td>
                          <td>{item.technical_specifications || "—"}</td>
                        </tr>
                      ))}
                      <tr className="ql-total-row">
                        <td colSpan="2"><strong>Total Quantity</strong></td>
                        <td style={{ textAlign: "center" }}><strong>{totalQty}</strong></td>
                        <td></td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <div className="ql-section">
                  <div className="ql-section-title">3. Submission Deadline</div>
                  <table className="ql-info-table">
                    <tbody>
                      <tr>
                        <td className="ql-info-label">Quotation Deadline</td>
                        <td className="ql-deadline-value">{formatDate(letterData.quotationDeadline)}</td>
                      </tr>
                      {letterData.requestedDeliveryDate && (
                        <tr>
                          <td className="ql-info-label">Requested Delivery</td>
                          <td>{formatDate(letterData.requestedDeliveryDate)}</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                <div className="ql-section">
                  <div className="ql-section-title">4. Contact Information</div>
                  <div className="ql-contact-block">
                    <strong>Supply Branch — Procurement Department</strong>
                    <span>Wayamba University of Sri Lanka</span>
                    <span>Kuliyapitiya, Sri Lanka</span>
                    <span>Tel: +94 37 228 1000</span>
                  </div>
                </div>

                {letterData.additionalNotes && (
                  <div className="ql-section">
                    <div className="ql-section-title">5. Additional Instructions</div>
                    <div className="ql-notes-box">{letterData.additionalNotes}</div>
                  </div>
                )}

                <p className="ql-body-para" style={{ marginTop: "1.5rem" }}>
                  Please ensure your quotation is submitted before the deadline stated above.
                  Quotations received after the deadline will not be considered.
                </p>

                <div className="ql-closing">
                  Yours faithfully,<br /><br /><br />
                  <div className="ql-sig-line"></div>
                  <div><strong>Director / Deputy Registrar</strong></div>
                  <div>Procurement Department</div>
                  <div>Wayamba University of Sri Lanka</div>
                </div>

              </div>
            </div>

          </div>
        </div>
      )}
    </div>
  );
}