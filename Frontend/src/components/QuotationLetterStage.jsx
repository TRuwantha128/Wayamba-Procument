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

// A letter as a PDF file: each page of the letter is drawn to an image and put on an A4 page.
const CAPTURE_CSS = `
  html, body { background: #fff !important; }
  body { padding: 0 !important; }
  .page { margin: 0 !important; box-shadow: none !important; }
`;

const fileSafe = (s) => String(s || "").replace(/[\\/:*?"<>|]+/g, "-").replace(/\s+/g, " ").trim().slice(0, 80);

const saveBlob = (blob, name) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
};

const loadLogoDataUrl = () =>
  new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      canvas.getContext("2d").drawImage(img, 0, 0);
      resolve(canvas.toDataURL("image/jpeg"));
    };
    img.onerror = () => resolve(null);
    img.src = universityLogo;
  });

const htmlToPdf = async (html) => {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import("html2canvas"), import("jspdf")]);
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = "position:fixed;left:-10000px;top:0;width:900px;height:1300px;border:0;";
  document.body.appendChild(frame);
  try {
    const doc = frame.contentDocument;
    doc.open();
    doc.write(html);
    doc.close();
    await new Promise((r) => setTimeout(r, 60));
    if (doc.fonts?.ready) await doc.fonts.ready;
    await Promise.all([...doc.images].map((img) => (img.complete ? null : new Promise((r) => { img.onload = r; img.onerror = r; }))));
    const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait", compress: true });
    const pages = [...doc.querySelectorAll(".page")];
    for (let i = 0; i < pages.length; i++) {
      const canvas = await html2canvas(pages[i], { scale: 2, backgroundColor: "#ffffff", logging: false, windowWidth: 900 });
      if (i > 0) pdf.addPage();
      pdf.addImage(canvas.toDataURL("image/jpeg", 0.9), "JPEG", 0, 0, 210, 297);
    }
    return pdf.output("blob");
  } finally {
    frame.remove();
  }
};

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
  const [previewId, setPreviewId] = useState(null);
  const [progress, setProgress] = useState("");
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
    html, body { background: #fff; }
    body { font-family: 'Times New Roman', Times, serif; color: #000; font-size: 12pt; }
    .si { font-family: 'Iskoola Pota', 'Nirmala UI', 'Noto Sans Sinhala', 'Noto Serif Sinhala', 'LKLUG', sans-serif; }
    .ta { font-family: 'Latha', 'Nirmala UI', 'Vijaya', 'Noto Sans Tamil', 'Noto Serif Tamil', 'Lohit Tamil', sans-serif; }
    .page { position: relative; width: 210mm; height: 297mm; padding: 12mm 20mm 14mm 22mm; overflow: hidden; page-break-after: always; break-after: page; }
    .page:last-child { page-break-after: auto; break-after: auto; }
    .lh { width: 100%; border-collapse: collapse; color: #4a1b1a; }
    .lh > tbody > tr > td { vertical-align: top; padding: 0; }
    .lh-side { width: 52mm; }
    .lh-col { border-collapse: collapse; }
    .lh-col td { vertical-align: middle; padding: 0 0 2mm 0; }
    .lh-lbl { width: 17mm; line-height: 1.15; white-space: nowrap; }
    .lh-lbl span { display: block; }
    .lh-lbl .si { font-size: 7.5pt; }
    .lh-lbl .ta { font-size: 6.5pt; }
    .lh-lbl .en { font-size: 7pt; font-family: 'Bodoni MT Condensed', 'Times New Roman', serif; }
    .brace { width: 3.5mm; font-size: 24pt; line-height: 1; font-weight: 300; text-align: center; }
    .lh-val { font-size: 8.5pt; white-space: nowrap; color: #000; padding-left: 1mm !important; }
    .lh-val.date { font-size: 9pt; }
    .lh-center { text-align: center; }
    .lh-center img { width: 22mm; height: 22mm; object-fit: contain; display: block; margin: 0 auto; }
    .names { text-align: center; color: #4a1b1a; margin-top: -3mm; }
    .names .si { font-size: 12.5pt; font-weight: 700; line-height: 1.3; }
    .names .ta { font-size: 10pt; line-height: 1.35; }
    .names .en { font-family: Arial, Helvetica, sans-serif; font-size: 12.5pt; font-weight: 700; line-height: 1.3; white-space: nowrap; }
    .branch { width: 100%; border-collapse: collapse; border-bottom: 1px solid #4a1b1a; margin-top: 2mm; color: #4a1b1a; }
    .branch td { vertical-align: bottom; padding: 0 0 0.8mm 0; }
    .branch td + td { text-align: right; }
    .branch .si { font-size: 11pt; font-weight: 700; }
    .branch .en { font-family: 'Albertus', Arial, sans-serif; font-size: 10pt; }
    .to-wrap { width: 100%; border-collapse: collapse; margin-top: 5mm; }
    .to-wrap td { vertical-align: top; padding: 0; }
    .to-wrap td + td { width: 52mm; }
    .to { font-size: 12pt; line-height: 1.6; }
    .to .dots { letter-spacing: 1px; }
    .important { width: 50mm; height: 50mm; border: 1px solid #000; border-radius: 50%; padding: 6.5mm 7mm 0; font-size: 7.5pt; font-style: italic; text-align: justify; line-height: 1.3; }
    .important b { display: block; text-align: center; font-style: normal; text-decoration: underline; margin-bottom: 1mm; }
    .salute { margin-top: 1mm; }
    .qno { margin-top: 5mm; }
    .subject { text-align: center; font-weight: 700; text-decoration: underline; text-transform: uppercase; margin: 7mm 0 4mm; }
    .para { text-align: justify; line-height: 1.6; margin-bottom: 4.5mm; }
    .para sup { font-size: 0.65em; }
    .u { text-decoration: underline; }
    .close { margin-top: 2mm; }
    .sign { margin-top: 12mm; }
    .pto { position: absolute; right: 20mm; bottom: 34mm; font-style: italic; font-size: 11pt; }
    .foot { position: absolute; left: 20mm; right: 20mm; bottom: 10mm; text-align: center; font-size: 7.5pt; line-height: 1.45; color: #4a1b1a; }
    .foot .en { font-family: Arial, Helvetica, sans-serif; font-weight: 700; }
    .foot .web { font-family: Arial, Helvetica, sans-serif; font-style: italic; font-weight: 700; margin-top: 1mm; }
    .terms-wrap { padding-top: 14mm; font-size: 12pt; line-height: 1.85; }
    .terms { width: 100%; border-collapse: collapse; }
    .terms td { vertical-align: top; padding: 0 0 1.2mm 0; text-align: justify; }
    .terms td.n { width: 9mm; }
    @page { size: A4 portrait; margin: 0; }
    @media screen {
      html, body { background: #e5e7eb; }
      body { padding: 16px 0; }
      .page { margin: 0 auto 16px; background: #fff; box-shadow: 0 4px 18px rgba(0,0,0,0.18); }
    }
  `;

  const buildLetterHTML = (logoSrc, onlySupplier) => {
    const items = selectedJob.items || [];
    const itemNames = items.map(i => i.item_name).join(", ") || "ITEMS";
    const selectedSuppliersList = getSelectedSuppliers();
    const recipients = onlySupplier ? [onlySupplier] : selectedSuppliersList.length ? selectedSuppliersList : [null];
    const termsHtml = TERMS_HTML.map((t, i) => `<tr><td class="n">${i + 1})</td><td>${t}</td></tr>`).join("");
    const dots = "……………………………….";

    const row = (si, ta, en, value, cls = "") => `
      <tr><td class="lh-lbl"><span class="si">${si}</span><span class="ta">${ta}</span><span class="en">${en}</span></td>
      <td class="brace">}</td><td class="lh-val ${cls}">${value}</td></tr>`;

    const letter = (s) => {
      const lines = s ? getSupplierAddressLines(s) : [];
      while (lines.length < 4) lines.push(`<span class="dots">${dots}</span>`);
      return `
      <div class="page">
        <table class="lh"><tbody><tr>
          <td class="lh-side"><table class="lh-col"><tbody>
            ${row("ඔබේ අංකය", "உமது இலக்கம்", "Your No.", "")}
            ${row("මගේ අංකය", "எனது இலக்கம்", "My No.", "")}
            ${row("දිනය", "திகதி", "Date", formatDate(new Date().toISOString()), "date")}
          </tbody></table></td>
          <td class="lh-center">
            ${logoSrc ? `<img src="${logoSrc}" alt="" />` : ""}
          </td>
          <td class="lh-side"><table class="lh-col"><tbody>
            ${row("දුරකථන", "தொலைபேசி", "Telephone", "+94 (0)37 2283617")}
            ${row("ෆැක්ස්", "தொலைநகல்", "Fax", "+94 (0)37 2284217")}
            ${row("ඊ-මේල්", "மின்னஞ்சல்", "e-mail", "supplies@wyb.ac.lk")}
          </tbody></table></td>
        </tr></tbody></table>
        <div class="names">
          <div class="si">ශ්‍රී ලංකා වයඹ විශ්වවිද්‍යාලය</div>
          <div class="ta">இலங்கை வயம்ப பல்கலைக்கழகம்</div>
          <div class="en">WAYAMBA UNIVERSITY OF SRI LANKA</div>
        </div>
        <table class="branch"><tbody><tr><td class="si">සැපයුම් අංශය</td><td class="en">Supplies Branch</td></tr></tbody></table>

        <table class="to-wrap"><tbody><tr>
          <td class="to">The Manager,<br/>${lines.join("<br/>")}</td>
          <td><div class="important">
            <b>IMPORTANT</b>
            When sending quotations please ensure to indicate the <span class="u">Quotation no. and the closing date of the tender at the top left hand corner of the envelope</span> and address all documents to the chairman, Tender Board, Wayamba University Kuliyapitiya.
          </div></td>
        </tr></tbody></table>

        <p class="salute">Dear Sir,</p>
        <p class="qno">Quotation No.: (${selectedJob.job_number})</p>
        <div class="subject">Purchasing of ${itemNames}</div>

        <p class="para">Sealed Quotations are invited for the supply of the items included in the annexed form. The duly completed quotations marked <b><i>“Quotation No &amp; Closing date”</i></b> on the <b class="u">top left hand corner of the envelope</b> should be sent under registered cover to reach the Chairman, Tender Board, Wayamba University of Sri Lanka, Kuliyapitiya on or before <b class="u">${formatDateHTML(letterData.quotationDeadline)}</b> (<b><i>Quotation should be <span class="u">reach to</span> University</i></b>).</p>

        <p class="para">The University may at its discretion increase or reduce the quantity to be actually purchased. Any special <b>DISCOUNT</b> allowed to the University should also be indicated. Successful suppliers should be prepared to extent <b>ONE MONTH</b> credit facility.</p>
        ${letterData.additionalNotes ? `<p class="para"><i>${letterData.additionalNotes}</i></p>` : ""}
        <p class="para">The decision of the Tender Board shall be final.</p>

        <p class="close">Yours faithfully,</p>
        <p class="sign">Deputy Bursar / Supplies</p>

        <div class="pto">(PTO)</div>
        <div class="foot">
          <div class="si">ලයනල් ජයතිලක මාවත, කණදුල්ල, කුලියාපිටිය, ශ්‍රී ලංකාව - 60200</div>
          <div class="ta">லயனல் ஜயதிலக மாவத்தை, கணதுல்ல, குளியாப்பிட்டிய, இலங்கை - 60200</div>
          <div class="en">Lionel Jayathilake Mawatha, Kanadulla, Kuliyapitiya, Sri Lanka – 60200</div>
          <div class="web">Web: www.wyb.ac.lk</div>
        </div>
      </div>
      <div class="page">
        <div class="terms-wrap"><table class="terms"><tbody>${termsHtml}</tbody></table></div>
      </div>`;
    };

    return recipients.map(letter).join("");
  };

  const letterFileName = (s) => `Quotation request ${fileSafe(selectedJob.job_number)}${s ? ` - ${fileSafe(s.name)}` : ""}.pdf`;

  const buildLetterDocument = (logoSrc, onlySupplier, extraCss = "") => `<!DOCTYPE html><html><head><meta charset="utf-8"/>
      <title>${onlySupplier ? letterFileName(onlySupplier).replace(/\.pdf$/, "") : `Quotation Request — ${selectedJob.job_number}`}</title>
      <style>${getPrintStyles()}${extraCss}</style>
    </head><body>${buildLetterHTML(logoSrc, onlySupplier)}</body></html>`;

  // One PDF per supplier, each with that supplier's name and address.
  const makeLetterPdfs = async () => {
    const logo = await loadLogoDataUrl();
    const list = getSelectedSuppliers();
    const used = new Set();
    const out = [];
    for (let i = 0; i < list.length; i++) {
      setProgress(`Preparing letter ${i + 1} of ${list.length}…`);
      let name = letterFileName(list[i]);
      if (used.has(name)) name = name.replace(/\.pdf$/, ` (${list[i].id}).pdf`);
      used.add(name);
      out.push({ supplier: list[i], name, blob: await htmlToPdf(buildLetterDocument(logo, list[i], CAPTURE_CSS)) });
    }
    setProgress("");
    return out;
  };

  const downloadLetters = async (pdfs) => {
    if (pdfs.length === 1) {
      saveBlob(pdfs[0].blob, pdfs[0].name);
      return;
    }
    const { default: JSZip } = await import("jszip");
    const zip = new JSZip();
    pdfs.forEach((p) => zip.file(p.name, p.blob));
    saveBlob(await zip.generateAsync({ type: "blob" }), `Quotation letters ${fileSafe(selectedJob.job_number)}.zip`);
  };

  const handleDownloadAll = async () => {
    setGenerating(true);
    setError("");
    try {
      await downloadLetters(await makeLetterPdfs());
    } catch {
      setError("The letters could not be made as PDF files. Use Print / Save PDF instead.");
    } finally {
      setProgress("");
      setGenerating(false);
    }
  };

  const previewSupplier = () => {
    const list = getSelectedSuppliers();
    return list.find((s) => s.id === previewId) || list[0] || null;
  };

  const handlePrintPDF = () => {
    setGenerating(true);
    loadLogoDataUrl().then((logo) => openPrint(logo, previewSupplier()));
  };

  const openPrint = (logoDataUrl, onlySupplier) => {
    const printWindow = window.open("", "_blank", "width=960,height=800");
    if (!printWindow) {
      dialog.alert("Pop-up blocked. Please allow pop-ups for this site and try again.");
      setGenerating(false);
      return;
    }
    printWindow.document.write(buildLetterDocument(logoDataUrl, onlySupplier));
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => { printWindow.print(); setGenerating(false); }, 600);
  };

  // Sends the request with each supplier's own letter PDF (emailed to that supplier
  // and shown in their supplier portal). Returns the PDFs, or [] if they could not be made.
  const sendLetters = async () => {
    await api.post(`/procurement/jobs/${selectedJob.id}/select-suppliers`, {
      supplierIds: selectedSupplierIds,
    });

    let pdfs = [];
    try {
      pdfs = await makeLetterPdfs();
    } catch {
      pdfs = [];
      setProgress("");
    }

    setProgress("Sending…");
    const form = new FormData();
    form.append("submissionDeadline", letterData.quotationDeadline);
    form.append("requestedDeliveryDate", letterData.requestedDeliveryDate || "");
    form.append("additionalNotes", letterData.additionalNotes || "");
    form.append("supplierIds", JSON.stringify(emailRecipients.map(s => s.id)));
    pdfs.forEach((p) => form.append(`letter_${p.supplier.id}`, p.blob, p.name));
    try {
      await api.post(`/procurement/jobs/${selectedJob.id}/generate-letters`, form, {
        headers: { "Content-Type": "multipart/form-data" },
      });
    } finally {
      setProgress("");
    }
    return pdfs;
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
      await sendLetters();

      setSuccess(`Quotation letters sent to ${emailRecipients.length} supplier(s)`);
      setShowPreview(false);
      if (onSent) onSent(emailRecipients.length);
    } catch (err) {
      setError(err.response?.data?.message || "Failed to send emails");
    } finally {
      setSendingEmail(false);
    }
  };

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
      const pdfs = await sendLetters();

      // The officer gets a separate letter file for each supplier.
      if (pdfs.length) await downloadLetters(pdfs).catch(() => {});
      else openPrint(await loadLogoDataUrl());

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
            {sendingEmail ? (progress || "Submitting...") : "✉️ Submit & Send to Suppliers"}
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
                <button className="ql-modal-print-btn" onClick={handlePrintPDF} disabled={generating || sendingEmail}>
                  {generating && !progress ? "⏳ Opening..." : "🖨️ Print / Save PDF"}
                </button>
                {emailRecipients.length > 1 && (
                  <button className="ql-modal-print-btn" onClick={handleDownloadAll} disabled={generating || sendingEmail}>
                    {generating && progress ? `⏳ ${progress}` : `⬇️ Download ${emailRecipients.length} letters`}
                  </button>
                )}
                <button
                  className="ql-modal-send-btn"
                  onClick={handleSendEmails}
                  disabled={sendingEmail || emailRecipients.length === 0}
                >
                  {sendingEmail ? (progress || "Sending...") : `✉️ Send to ${emailRecipients.length} Supplier(s)`}
                </button>
                <button className="ql-modal-close-btn" onClick={() => setShowPreview(false)} title="Close (Esc)">✕</button>
              </div>
            </div>

            {emailRecipients.length > 1 && (
              <div className="ql-letter-tabs" role="tablist" aria-label="Letter for supplier">
                {emailRecipients.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    role="tab"
                    aria-selected={previewSupplier()?.id === s.id}
                    className={`ql-letter-tab ${previewSupplier()?.id === s.id ? "active" : ""}`}
                    onClick={() => setPreviewId(s.id)}
                  >
                    {s.name}
                  </button>
                ))}
              </div>
            )}

            <div className="ql-modal-body" style={{ padding: 0 }}>
              <iframe
                title="Quotation letter preview"
                srcDoc={buildLetterDocument(universityLogo, previewSupplier())}
                style={{ width: "100%", height: "100%", border: 0, display: "block" }}
              />
            </div>

          </div>
        </div>
      )}
    </div>
  );
}