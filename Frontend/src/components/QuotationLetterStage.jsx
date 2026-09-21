import { useState, useEffect } from "react";
import api from "../api/client";
import Alert from "../components/Alert";
import universityLogo from "../assets/1.jpeg";
import "./QuotationLetterStage.css";
import { dialog } from "../utils/dialog";

const TERMS_HTML = [
  "Please indicate the TAXES separately if you are quoting for same.",
  "Please ensure to indicate the Trade Name and Country of Origin, failing which the quotation will not be entertained.",
  "State the maximum validity period of your quotation. <strong>(Minimum of 02 months' validity period should be given).</strong>",
  "Free transport to the University by the supplier.",
  "Fax quotations are not entertained if the originals are not submitted before the due date.",
  "Any alteration in the rates should be authenticated by the supplier.",
  "For further details, contact who has signed above, over the Telephone No. 037-2283617.",
  "<strong>Quotation No, and the Closing Date should be marked on the top left corner of the envelope.</strong>",
  "Price in both figures and word should clearly be indicated in the annexed form.",
  "Supplier should be prepared to supply the quoted items <strong>within one month after placing the order.</strong> If not action will be taken to black-list, the Registered Suppliers list in future.",
  "Please indicate the Warranty period.",
  "University of Wayamba VAT No. 4091-57602-2525. <em><u>Please indicate your VAT Number in your quotation</u></em>. <strong>Declaration of VAT registration number is a mandatory requirement for determination of tenders and any tendered who do not declare his/her VAT registration number will be liable for rejection of the tender. If any Tender is not registered for VAT he/she should indicate the net value of the tender. Under these category tenderers should obtain a letter from the Commissioner of Inland Revenue Department, certifying that the Company has not been registered for VAT should be attached to the tender.</strong>",
];

export default function QuotationLetterStage({ selectedJob, selectedSupplierIds, suppliers, onSent }) {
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

  // Splits "Name" + "Address, Part2, Part3" into separate lines:
  // ["Name", "Address", "Part2", "Part3"] — matches the 4-line
  // dotted placeholder format instead of cramming everything onto one line.
  const getSupplierAddressLines = (s) => {
    const parts = [s.name];
    if (s.address) {
      s.address.split(",").map(p => p.trim()).filter(Boolean).forEach(p => parts.push(p));
    }
    return parts;
  };

  const formatDate = (dateString) => {
    if (!dateString) return "";
    const d = new Date(dateString);
    const day = String(d.getDate()).padStart(2, "0");
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const year = d.getFullYear();
    return `${day}.${month}.${year}`;
  };

  // ── Ordinal-day date formatting (e.g. "14th August 2026") ──
  const getOrdinalSuffix = (day) => {
    if (day > 3 && day < 21) return "th";
    switch (day % 10) {
      case 1: return "st";
      case 2: return "nd";
      case 3: return "rd";
      default: return "th";
    }
  };

  // For the print window (raw HTML string) — uses a real <sup> tag
  const formatDateHTML = (dateString) => {
    if (!dateString) return "";
    const d = new Date(dateString);
    const day = d.getDate();
    const month = d.toLocaleDateString("en-GB", { month: "long" });
    const year = d.getFullYear();
    return `${day}<sup>${getOrdinalSuffix(day)}</sup> ${month} ${year}`;
  };

  // For the React preview (JSX) — returns actual elements, not a string
  const formatDateJSX = (dateString) => {
    if (!dateString) return "";
    const d = new Date(dateString);
    const day = d.getDate();
    const month = d.toLocaleDateString("en-GB", { month: "long" });
    const year = d.getFullYear();
    return (
      <>
        {day}
        <sup>{getOrdinalSuffix(day)}</sup> {month} {year}
      </>
    );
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
      width: 794px;
      min-height: 1123px;
      padding: 50px 55px 40px;
      font-size: 12pt; line-height: 1.55;
    }
    .letterhead-top { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 4px; }
    .ref-box, .contact-box { font-size: 8pt; width: 148px; flex-shrink: 0; }
    .ref-row, .contact-row { display: flex; justify-content: space-between; align-items: flex-end; margin-bottom: 4px; gap: 4px; }
    .ref-row-date { justify-content: flex-start; gap: 6px; }
    .ref-date-value { font-size: 8pt; white-space: nowrap; }
    .ref-label-group { display: flex; flex-direction: column; }
    .ref-label-si { font-size: 7pt; color: #333; }
    .ref-label { font-weight: 700; white-space: nowrap; font-size: 8pt; }
    .ref-dots {
      font-family: 'Times New Roman', Times, serif;
      letter-spacing: 1px;
      align-self: flex-end;
      white-space: nowrap;
    }
    .letterhead-center { text-align: center; flex: 1 1 auto; padding: 0 6px; min-width: 0; }
    .letterhead-center img { width: 58px; height: 58px; object-fit: contain; margin-bottom: 2px; }
    .sinhala-name { font-size: 10pt; margin: 2px 0; white-space: nowrap; }
    .uni-name { font-size: 12.5pt; font-weight: 700; white-space: nowrap; letter-spacing: 0.2px; }
    .branch-line-row { display: flex; justify-content: space-between; margin: 6px 0 4px; font-size: 10.5pt; font-weight: 700; }
    .branch-line-row span { text-decoration: underline; }
    .header-underline { border: none; border-top: 1px solid #333; margin-bottom: 14px; }
    .important-note { float: right; width: 195px; border: 1px solid #333; border-radius: 10px; padding: 10px 13px; font-size: 8pt; text-align: center; margin: 0 0 12px 18px; font-style: italic; line-height: 1.5; }
    .important-title { font-weight: 700; text-decoration: underline; font-style: normal; margin-bottom: 6px; font-size: 8.5pt; }
    .to-block { margin-bottom: 18px; font-size: 11pt; line-height: 1.85; }
    .salutation { margin-bottom: 16px; font-size: 12pt; clear: both; }
    .quotation-no-line { margin-bottom: 20px; font-size: 11pt; }
    .subject-line { text-align: center; font-weight: 700; text-decoration: underline; text-transform: uppercase; margin-bottom: 18px; font-size: 12pt; }
    .body-para { margin-bottom: 14px; text-align: justify; font-size: 11.5pt; }
    .body-para sup, .quotation-no-line sup { font-size: 0.7em; }
    .closing-block { margin-top: 28px; font-size: 12pt; }
    .closing-block p { margin-bottom: 10px; }
    .sig-block { margin-top: 55px; font-size: 12pt; }
    .pto-note { text-align: right; margin-top: 40px; font-size: 11pt; font-style: italic; }
    .footer-address { text-align: center; margin-top: 60px; padding-top: 12px; font-size: 8pt; color: #333; line-height: 1.6; }
    .terms-page { page-break-before: always; padding-top: 60px; }
    .terms-list { list-style: none; counter-reset: term-counter; font-size: 11pt; line-height: 1.9; }
    .terms-list li { counter-increment: term-counter; margin-bottom: 12px; padding-left: 28px; position: relative; text-align: justify; }
    .terms-list li::before { content: counter(term-counter) ") "; position: absolute; left: 0; font-weight: 700; }
    @page { margin: 0; size: A4; }
    @media print { body { padding: 50px 55px 40px; width: auto; min-height: auto; } }
  `;

  const buildLetterHTML = (logoDataUrl) => {
    const items = selectedJob.items || [];
    const itemNames = items.map(i => i.item_name).join(", ") || "ITEMS";
    const selectedSuppliersList = getSelectedSuppliers();

    const toBlockContent = selectedSuppliersList.length > 0
      ? selectedSuppliersList.map(s => getSupplierAddressLines(s).join("<br/>")).join("<br/><br/>")
      : `……………………………<br/>……………………………<br/>……………………………<br/>……………………………`;

    const termsHtml = TERMS_HTML.map(t => `<li>${t}</li>`).join("");

    return `
      <div class="letterhead-top">
        <div class="ref-box">
          <div class="ref-row">
            <div class="ref-label-group">
              <span class="ref-label-si">ඔබේ අංකය</span>
              <span class="ref-label">Your No.</span>
            </div>
            <span class="ref-dots"></span>
          </div>
          <div class="ref-row">
            <div class="ref-label-group">
              <span class="ref-label-si">මගේ අංකය</span>
              <span class="ref-label">My No.</span>
            </div>
            <span class="ref-dots"></span>
          </div>
          <div class="ref-row ref-row-date">
            <div class="ref-label-group">
              <span class="ref-label-si">දිනය</span>
              <span class="ref-label">Date</span>
            </div>
            <span class="ref-date-value">${formatDate(new Date().toISOString())}</span>
          </div>
        </div>
        <div class="letterhead-center">
          ${logoDataUrl ? `<img src="${logoDataUrl}" alt="University Logo" />` : ""}
          <div class="sinhala-name">ශ්‍රී ලංකා වයඹ විශ්වවිද්‍යාලය</div>
          <div class="uni-name">WAYAMBA UNIVERSITY OF SRI LANKA</div>
        </div>
        <div class="contact-box">
          <div class="contact-row">
            <div class="ref-label-group">
              <span class="ref-label-si">දුරකථන</span>
              <span class="ref-label">Telephone</span>
            </div>
            <span>+94 (0)37 2283617</span>
          </div>
          <div class="contact-row">
            <div class="ref-label-group">
              <span class="ref-label-si">ෆැක්ස්</span>
              <span class="ref-label">Fax</span>
            </div>
            <span>+94 (0)37 2284217</span>
          </div>
          <div class="contact-row">
            <div class="ref-label-group">
              <span class="ref-label-si">ඊ-මේල්</span>
              <span class="ref-label">e-mail</span>
            </div>
            <span>supplies@wyb.ac.lk</span>
          </div>
        </div>
      </div>
      <div class="branch-line-row">
        <span>සැපයුම් අංශය</span>
        <span>Supplies Branch</span>
      </div>
      <hr class="header-underline" />

      <div class="important-note">
        <div class="important-title">IMPORTANT</div>
        When sending quotations please ensure to indicate the <em>Quotation no. and the closing date of the tender</em> at the top left hand corner of the envelope and address all documents to the Chairman, Tender Board, Wayamba University Kuliyapitiya.
      </div>

      <div class="to-block">
        The Manager,<br/>
        ${toBlockContent}
      </div>

      <p class="salutation">Dear Sir,</p>

      <p class="quotation-no-line"><strong>Quotation No.:</strong> ${selectedJob.job_number}</p>

      <div class="subject-line">Purchasing of ${itemNames}</div>

      <p class="body-para">
        Sealed Quotations are invited for the supply of the items included in the annexed form.
        The duly completed quotations marked <strong>"Quotation No &amp; Closing date"</strong> on the
        <strong>top left hand corner of the envelope</strong> should be sent under registered cover to reach the
        Chairman, Tender Board, Wayamba University of Sri Lanka, Kuliyapitiya on or before
        <strong>${formatDateHTML(letterData.quotationDeadline)}</strong>
        (<em>Quotation should be reach to University</em>).
      </p>

      <p class="body-para">
        The University may at its discretion increase or reduce the quantity to be actually purchased.
        Any special <strong>DISCOUNT</strong> allowed to the University should also be indicated.
        Successful suppliers should be prepared to extent <strong>ONE MONTH</strong> credit facility.
      </p>

      ${letterData.additionalNotes ? `
      <p class="body-para"><em>${letterData.additionalNotes}</em></p>` : ""}

      <p class="body-para">The decision of the Tender Board shall be final.</p>

      <div class="closing-block">
        <p>Yours faithfully,</p>
      </div>

      <div class="sig-block">
        Deputy Bursar / Supplies
      </div>

      <div class="pto-note">(PTO)</div>

      <div class="footer-address">
        <div>ලයනල් ජයතිලක මාවත, කණදුල්ල, කුලියාපිටිය, ශ්‍රී ලංකා - 60200</div>
        <div>Lionel Jayathilake Mawatha, Kanadulla, Kuliyapitiya, Sri Lanka &ndash; 60200</div>
        <div>Web: www.wyb.ac.lk</div>
      </div>

      <div class="terms-page">
        <ol class="terms-list">${termsHtml}</ol>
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
      dialog.alert("Pop-up blocked. Please allow pop-ups for this site and try again.");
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
    if (letterData.requestedDeliveryDate && letterData.quotationDeadline && letterData.requestedDeliveryDate < letterData.quotationDeadline) {
      setError("Requested delivery date must be on or after the quotation deadline");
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

      setSuccess(`Quotation letters sent to ${emailRecipients.length} supplier(s)`);
      setShowPreview(false);
      if (onSent) onSent(emailRecipients.length);
    } catch (err) {
      setError(err.response?.data?.message || "Failed to send emails");
    } finally {
      setSendingEmail(false);
    }
  };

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
    if (letterData.requestedDeliveryDate && letterData.requestedDeliveryDate < letterData.quotationDeadline) {
      setError("Requested delivery date must be on or after the quotation deadline");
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

      setTimeout(() => {
        if (onSent) onSent(emailRecipients.length);
        else window.location.reload();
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
              <span className="ql-hint">Optional · after the deadline</span>
            </label>
            <input
              id="requestedDeliveryDate" type="date" name="requestedDeliveryDate"
              value={letterData.requestedDeliveryDate} onChange={handleFieldChange}
              min={letterData.quotationDeadline || minDeadlineDate.toISOString().split("T")[0]}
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

                <div className="ql-letterhead-top">
                  <div className="ql-ref-box">
                    <div className="ql-ref-row">
                      <div className="ql-ref-label-group">
                        <span className="ql-ref-label-si">ඔබේ අංකය</span>
                        <span className="ql-ref-label">Your No.</span>
                      </div>
                      <span className="ql-ref-dots"></span>
                    </div>
                    <div className="ql-ref-row">
                      <div className="ql-ref-label-group">
                        <span className="ql-ref-label-si">මගේ අංකය</span>
                        <span className="ql-ref-label">My No.</span>
                      </div>
                      <span className="ql-ref-dots"></span>
                    </div>
                    <div className="ql-ref-row ql-ref-row-date">
                      <div className="ql-ref-label-group">
                        <span className="ql-ref-label-si">දිනය</span>
                        <span className="ql-ref-label">Date</span>
                      </div>
                      <span className="ql-ref-date-value">{formatDate(new Date().toISOString())}</span>
                    </div>
                  </div>
                  <div className="ql-letterhead-center">
                    <img src={universityLogo} alt="University Logo" className="ql-logo" />
                    <div className="ql-sinhala-name">ශ්‍රී ලංකා වයඹ විශ්වවිද්‍යාලය</div>
                    <div className="ql-uni-name-only">WAYAMBA UNIVERSITY OF SRI LANKA</div>
                  </div>
                  <div className="ql-contact-box">
                    <div className="ql-ref-row">
                      <div className="ql-ref-label-group">
                        <span className="ql-ref-label-si">දුරකථන</span>
                        <span className="ql-ref-label">Telephone</span>
                      </div>
                      <span>+94 (0)37 2283617</span>
                    </div>
                    <div className="ql-ref-row">
                      <div className="ql-ref-label-group">
                        <span className="ql-ref-label-si">ෆැක්ස්</span>
                        <span className="ql-ref-label">Fax</span>
                      </div>
                      <span>+94 (0)37 2284217</span>
                    </div>
                    <div className="ql-ref-row">
                      <div className="ql-ref-label-group">
                        <span className="ql-ref-label-si">ඊ-මේල්</span>
                        <span className="ql-ref-label">e-mail</span>
                      </div>
                      <span>supplies@wyb.ac.lk</span>
                    </div>
                  </div>
                </div>
                <div className="ql-branch-line-row">
                  <span>සැපයුම් අංශය</span>
                  <span>Supplies Branch</span>
                </div>
                <hr className="ql-header-line" />

                <div className="ql-important-note">
                  <div className="ql-important-title">IMPORTANT</div>
                  When sending quotations please ensure to indicate the <em>Quotation no. and the closing date of the tender</em> at the top left hand corner of the envelope and address all documents to the Chairman, Tender Board, Wayamba University Kuliyapitiya.
                </div>

                <div className="ql-to-block">
                  The Manager,<br />
                  {selectedSuppliersList.length > 0
                    ? selectedSuppliersList.map((s, idx) => (
                        <span key={s.id}>
                          {getSupplierAddressLines(s).map((line, i) => (
                            <span key={i}>{line}<br /></span>
                          ))}
                          {idx < selectedSuppliersList.length - 1 && <br />}
                        </span>
                      ))
                    : <>
                        ……………………………<br />
                        ……………………………<br />
                        ……………………………<br />
                        ……………………………<br />
                      </>
                  }
                </div>

                <p className="ql-salutation">Dear Sir,</p>

                <p style={{ marginBottom: "1.25rem", fontSize: "11pt" }}>
                  <strong>Quotation No.:</strong> {selectedJob.job_number}
                </p>

                <div style={{
                  textAlign: "center", fontWeight: 700, textDecoration: "underline",
                  textTransform: "uppercase", marginBottom: "1.25rem", fontSize: "12pt"
                }}>
                  Purchasing of {(selectedJob.items || []).map(i => i.item_name).join(", ") || "Items"}
                </div>

                <p className="ql-body-para">
                  Sealed Quotations are invited for the supply of the items included in the annexed form.
                  The duly completed quotations marked <strong>"Quotation No &amp; Closing date"</strong> on the{" "}
                  <strong>top left hand corner of the envelope</strong> should be sent under registered cover to
                  reach the Chairman, Tender Board, Wayamba University of Sri Lanka, Kuliyapitiya on or before{" "}
                  <strong>{formatDateJSX(letterData.quotationDeadline)}</strong>{" "}
                  (<em>Quotation should be reach to University</em>).
                </p>

                <p className="ql-body-para">
                  The University may at its discretion increase or reduce the quantity to be actually purchased.
                  Any special <strong>DISCOUNT</strong> allowed to the University should also be indicated.
                  Successful suppliers should be prepared to extent <strong>ONE MONTH</strong> credit facility.
                </p>

                {letterData.additionalNotes && (
                  <p className="ql-body-para" style={{ fontStyle: "italic" }}>{letterData.additionalNotes}</p>
                )}

                <p className="ql-body-para">The decision of the Tender Board shall be final.</p>

                <div className="ql-closing">
                  Yours faithfully,
                </div>

                <div style={{ marginTop: "55px", fontSize: "12pt" }}>Deputy Bursar / Supplies</div>

                <div className="ql-pto-note">(PTO)</div>

                <div className="ql-footer-address">
                  <div>ලයනල් ජයතිලක මාවත, කණදුල්ල, කුලියාපිටිය, ශ්‍රී ලංකා - 60200</div>
                  <div>Lionel Jayathilake Mawatha, Kanadulla, Kuliyapitiya, Sri Lanka &ndash; 60200</div>
                  <div>Web: www.wyb.ac.lk</div>
                </div>

                <div style={{ marginTop: "2.5rem", paddingTop: "1.5rem", borderTop: "1px dashed var(--gray-300)" }}>
                  <ol style={{ listStyle: "none", fontSize: "11pt", lineHeight: 1.9 }}>
                    {TERMS_HTML.map((termHtml, i) => (
                      <li
                        key={i}
                        style={{ marginBottom: "0.75rem", paddingLeft: "1.75rem", position: "relative", textAlign: "justify" }}
                      >
                        <span style={{ position: "absolute", left: 0, fontWeight: 700 }}>{i + 1})</span>
                        <span dangerouslySetInnerHTML={{ __html: termHtml }} />
                      </li>
                    ))}
                  </ol>
                </div>

              </div>
            </div>

          </div>
        </div>
      )}
    </div>
  );
}