import { useState, useEffect } from "react";
import "./PurchaseRequestForm.css";
import { dialog } from "../utils/dialog";

export default function PurchaseRequestForm({ requestData }) {
  const [showPreview, setShowPreview] = useState(false);
  const [printing, setPrinting] = useState(false);

  const purchaseRequestNo = requestData?.requestId
    ? String(requestData.requestId).replace(/^\d{4}-/, "")   // strip leading "YYYY-" → "FAS-CMIS-001"
    : "000";

  const items = requestData?.items || [];
  const formType = items.length > 0 && items[0].item_type === "IT" ? "IT" : "NON-IT";
  const isIT = formType === "IT";
  const formNo = "WU/SU/01";
  const formTitle = isIT
    ? "PURCHASE REQUISITION FORM –IT RELATED ITEMS"
    : "PURCHASE REQUISITION FORM –NON IT RELATED ITEMS";

  useEffect(() => {
    document.body.style.overflow = showPreview ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [showPreview]);

  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") setShowPreview(false); };
    if (showPreview) window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showPreview]);

  const formatDate = (dateString) => {
    if (!dateString) return "";
    return new Date(dateString).toLocaleDateString("en-GB", {
      year: "numeric", month: "long", day: "numeric",
    });
  };

  const esc = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const money = (v) => `Rs. ${Number(v || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const DOTS = "……………………………………………………………………………………………………………………………………..";

  const getPrintStyles = () => `
    * { margin: 0; padding: 0; box-sizing: border-box; }
    html, body { background: #fff; }
    body { font-family: 'Times New Roman', Times, serif; color: #000; font-size: 11pt; line-height: 1.2; }
    .page { position: relative; width: 297mm; height: 210mm; padding: 7mm 14mm 6mm; overflow: hidden; page-break-after: always; break-after: page; }
    .page:last-child { page-break-after: auto; break-after: auto; }
    table { border-collapse: collapse; }
    .head { width: 100%; }
    .head td { vertical-align: middle; padding: 0; }
    .head .to { width: 60mm; padding-left: 12mm; }
    .head .form-no { width: 60mm; text-align: center; }
    .title-box { width: 146mm; margin: 0 auto; border: 1px solid #000; border-bottom: none; text-align: center; font-weight: 700; padding: 1.5mm 2mm 1mm; }
    .title-box div + div { margin-top: 3mm; }
    .frame { width: 100%; border: 1.2px solid #000; }
    .frame td, .frame th { border: 1px solid #000; }
    .meta th { font-weight: 700; text-align: center; height: 9mm; }
    .meta td { height: 8mm; text-align: center; padding: 1mm 2mm; }
    .row-note td { padding: 2mm 2mm 1mm; font-weight: 700; font-size: 10.5pt; }
    .row-note .fill { font-weight: 400; }
    .items th { font-weight: 700; font-size: 10.5pt; text-align: center; padding: 1mm; }
    .items th small { display: block; font-weight: 400; font-size: 10pt; }
    .items td { vertical-align: top; padding: 1.5mm; font-size: 10.5pt; }
    .items .c { text-align: center; }
    .items .r { text-align: right; white-space: nowrap; }
    .items .desc { font-size: 9.5pt; font-style: italic; }
    .items tr.blank td { height: 26mm; }
    .below { border-left: 1.2px solid #000; border-right: 1.2px solid #000; border-bottom: 1.2px solid #000; padding: 4mm 2mm 2mm; }
    .just { width: 100%; font-weight: 700; }
    .just td { vertical-align: top; padding: 0; line-height: 1.45; }
    .just .lbl { width: 21mm; white-space: nowrap; }
    .just .text { font-weight: 400; }
    .dots { overflow: hidden; white-space: nowrap; }
    .imp { font-weight: 700; font-size: 11.5pt; margin-top: 4mm; }
    .sign { width: 100%; margin-top: 9mm; }
    .sign td { text-align: center; font-weight: 700; font-size: 11.5pt; }
    .sign .line { font-weight: 400; font-size: 10pt; letter-spacing: 0.5px; }
    .cats { width: 100%; margin-top: 3mm; }
    .cats > tbody > tr > td { vertical-align: top; padding: 0; }
    .cats h4 { font-size: 10.5pt; margin-bottom: 3mm; }
    .cat-list td { font-size: 10.5pt; padding: 0 4mm 0 0; line-height: 1.2; white-space: nowrap; }
    .rec { width: 100%; border: 1px solid #000; }
    .rec td, .rec th { border: 1px solid #000; padding: 0.5mm 1.5mm; font-size: 10.5pt; vertical-align: top; }
    .rec .cap { font-weight: 700; text-align: left; }
    .rec .sub { font-weight: 700; font-size: 9.5pt; }
    .rec .just-t { text-align: justify; }
    .spec { width: 100%; border: 1.2px solid #000; margin-top: 8mm; }
    .spec th, .spec td { border: 1px solid #000; vertical-align: top; }
    .spec th { font-weight: 700; text-align: center; padding: 1mm; height: 9mm; vertical-align: middle; }
    .spec td { padding: 1.5mm 2mm; font-size: 10.5pt; }
    .spec tr.item td { height: 16mm; }
    .spec .no { width: 11mm; text-align: center; }
    .spec .it { width: 35mm; }
    .spec .recbox { height: 22mm; font-weight: 700; }
    .spec .signbox { height: 48mm; }
    .spec .centre { text-align: center; margin-top: 2mm; }
    .spec .sigs { width: 100%; margin-top: 18mm; }
    .spec .sigs td { border: none; padding: 0; vertical-align: top; font-size: 10.5pt; }
    .spec .sigs .r { text-align: left; width: 58mm; }
    .pre { white-space: pre-wrap; }
    @page { size: A4 landscape; margin: 0; }
    @media screen {
      html, body { background: #e5e7eb; }
      body { padding: 16px 0; }
      .page { margin: 0 auto 16px; background: #fff; box-shadow: 0 4px 18px rgba(0,0,0,0.18); }
    }
  `;

  const IT_CATEGORIES = [
    ["Audio Visual Equipment &amp; Consumables", "Calculators"],
    ["Electronic Equipment &amp;  Consumables", "Photocopiers"],
    ["Roneo  Machines", "CCTV Camera Systems"],
    ["Communication Equipment", "Fax Machines"],
    ["Electric and Manual Typewriters", ""],
    ["Computers, Computer Software and Hardware Items", ""],
    ["Computer Networking", ""],
  ];
  const NON_IT_CATEGORIES = [
    ["Wooden Furniture", "Electrical Items"],
    ["Steel Furniture", "Lab Chemicals &amp; Equipment"],
    ["Fiber Furniture", "Air conditioners"],
    ["Polymer &amp; Plastic Furniture", "Sport Goods &amp; Wear"],
    ["MDF Furniture", "Hardware Items &amp; Others"],
  ];

  const buildPage1 = () => {
    const rows = items.length
      ? items.map((item, idx) => `
        <tr>
          <td class="c">${idx + 1}</td>
          <td>${esc(item.item_name)}${item.item_description ? `<div class="desc">${esc(item.item_description)}</div>` : ""}</td>
          <td class="c">${esc(item.existing_quantity ?? 0)}</td>
          <td class="c">${esc(item.quantity ?? "")}</td>
          <td class="r">${item.estimated_cost !== undefined && item.estimated_cost !== null && item.estimated_cost !== "" ? money(item.estimated_cost) : ""}</td>
          <td>${esc(item.specification_reference || "")}</td>
          <td>${esc(item.drawing_reference || "")}</td>
        </tr>`).join("")
      : `<tr class="blank"><td></td><td></td><td></td><td></td><td></td><td></td><td></td></tr>`;
    const pad = items.length && items.length < 3 ? `<tr><td style="height:${(3 - items.length) * 9}mm"></td><td></td><td></td><td></td><td></td><td></td><td></td></tr>` : "";

    const faculty = requestData.faculty
      ? `${requestData.faculty}${requestData.department ? " / " + requestData.department : ""}`
      : requestData.department || "";

    const justification = requestData.justification
      ? `<div class="text pre">${esc(requestData.justification)}</div>`
      : `<div class="dots">${DOTS}</div><div class="dots">${DOTS}</div><div class="dots">${DOTS}</div><div class="dots">${DOTS}</div>`;

    const cats = (isIT ? IT_CATEGORIES : NON_IT_CATEGORIES)
      .map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join("");

    const rec = isIT
      ? `<table class="rec">
          <tr><td class="cap">Specifications should be Recommended as follows;</td></tr>
          <tr><td style="font-weight:700;font-size:11pt">Director / ICT Centre (Kuliyapitiya / Makandura)</td></tr>
          <tr><td class="just-t">Audio Visual Equipment &amp; Consumables, Calculators, Electronic Equipment &amp; Consumables, Photocopiers, Roneo Machines, CCTV Camera Systems, Communication Equipment, Fax Machines, Electric and Manual Typewriters, Computers, Computer Software and Hardware Items, Computer Networking</td></tr>
        </table>`
      : `<table class="rec">
          <tr><td class="cap" colspan="3">Specifications should be Recommended as follows;</td></tr>
          <tr><td class="sub" style="width:48%">Works Engineer</td><td class="sub" style="width:25%;text-align:center">Department Head</td><td class="sub" style="text-align:center">Director/Physical Education</td></tr>
          <tr><td class="just-t">Wooden Furniture, Fiber Furniture, Steel Furniture, Polymer &amp; Plastic Furniture, MDF Furniture, Hardware Items &amp; Others, Electrical Items, Air conditioners</td><td style="text-align:center">Lab Chemicals &amp; Equipment</td><td style="text-align:center">Sport Goods &amp; Wear</td></tr>
        </table>`;

    return `
      <div class="page">
        <table class="head"><tr>
          <td class="to">To: DB /SAB/AB-(LS)</td>
          <td><div class="title-box"><div>${formTitle}</div><div>WAYAMBA UNIVERSITY OF SRI LANKA</div></div></td>
          <td class="form-no">FORM NO: ${formNo}</td>
        </tr></table>

        <table class="frame">
          <tr class="meta"><th style="width:24%">Date</th><th style="width:29%">Requisition No</th><th>${isIT ? "Faculty / Department" : "Faculty/ Department"}</th></tr>
          <tr class="meta"><td>${esc(formatDate(requestData.submittedDate || new Date().toISOString()))}</td><td>${esc(purchaseRequestNo)}</td><td>${esc(faculty)}</td></tr>
          <tr class="row-note"><td colspan="3">Required funds are available in <span class="fill">${requestData.fundingSource ? esc(requestData.fundingSource) : "…………………………………………………………………………….."}</span><br/>(Capital Grant / Recurrent Grant/ Research Grant/ other please specify)</td></tr>
          <tr class="row-note"><td colspan="3">Action Plan Reference:- <span class="fill">${esc(requestData.actionPlanRef || "")}</span></td></tr>
          <tr><td colspan="3" style="padding:0;border:none">
            <table class="items" style="width:100%">
              <tr>
                <th style="width:5%;border-left:none">Item<br/>No</th>
                <th style="width:21%">Item &amp; Description<small>[Please use separate forms for different categories]</small></th>
                <th style="width:9%">Existing<br/>Qty</th>
                <th style="width:9%">Requested<br/>Qty</th>
                <th style="width:18%">Estimated Cost</th>
                <th style="width:21%">Specifications Reference</th>
                <th style="border-right:none">Drawing Reference</th>
              </tr>
              ${rows}${pad}
            </table>
          </td></tr>
        </table>

        <div class="below">
          <table class="just"><tr><td class="lbl">Justification: -</td><td>${justification}</td></tr></table>
          <div class="imp">Very important: - Filling all the cages is mandatory.</div>
          <table class="sign"><tr>
            <td style="width:50%"><div class="line">………………………………………</div>Head of Branch / Head of Dept.</td>
            <td><div class="line">………………………………………</div>Approved by Dean / Librarian / Registrar / Bursar</td>
          </tr></table>
          <table class="cats"><tr>
            <td style="width:45%"><h4>Different Categories</h4><table class="cat-list">${cats}</table></td>
            <td>${rec}</td>
          </tr></table>
        </div>
      </div>
    `;
  };

  const buildPage2 = () => {
    const list = items.map((item, idx) => `
      <tr class="item">
        <td class="no">${idx + 1}</td>
        <td class="it">${esc(item.item_name)}</td>
        <td class="pre">${esc(item.technical_specifications || "")}</td>
      </tr>`);
    while (list.length < 4) list.push(`<tr class="item"><td class="no"></td><td class="it"></td><td></td></tr>`);

    return `
      <div class="page">
        <table class="spec">
          <tr><th class="no">Item<br/>No.</th><th class="it">Item</th><th>Specifications</th></tr>
          ${list.join("")}
          <tr><td class="no"></td><td colspan="2" class="recbox">Recommendations for specifications :</td></tr>
          <tr><td class="no"></td><td colspan="2" class="signbox">
            <div class="centre">Recommended / not recommended the above specifications</div>
            <table class="sigs"><tr>
              <td>………………………………………<br/>1.&nbsp; Director / Computer Unit<br/>&nbsp;&nbsp;&nbsp;&nbsp; Kuliyapitiya / Makandura</td>
              <td class="r">………………………………………<br/>2.&nbsp; System Engineer<br/>&nbsp;&nbsp;&nbsp;&nbsp; Kuliyapitiya / Makandura</td>
            </tr></table>
          </td></tr>
        </table>
      </div>
    `;
  };

  const buildDocument = () => `<!DOCTYPE html><html><head><meta charset="utf-8"/>
      <title>${formTitle} — ${purchaseRequestNo}</title>
      <style>${getPrintStyles()}</style>
    </head><body>${buildPage1()}${isIT ? buildPage2() : ""}</body></html>`;

  const handlePrint = () => {
    setPrinting(true);
    const printWindow = window.open("", "_blank", "width=1400,height=900");
    if (!printWindow) {
      dialog.alert("Pop-up blocked. Please allow pop-ups for this site and try again.");
      setPrinting(false);
      return;
    }
    printWindow.document.write(buildDocument());
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => { printWindow.print(); setPrinting(false); }, 500);
  };

  return (
    <div className="purchase-request-wrapper">
      <button className="btn-purchase-request" onClick={() => setShowPreview(true)}>
        📋 Purchase Request
      </button>

      {showPreview && (
        <div className="pr-modal-overlay"
          onClick={(e) => { if (e.target === e.currentTarget) setShowPreview(false); }}>
          <div className="pr-modal">

            <div className="pr-modal-topbar">
              <div className="pr-modal-topbar-left">
                <span className="pr-modal-title">Purchase Request Preview</span>
                <span className="pr-modal-ref">{purchaseRequestNo}</span>
                <span className="pr-modal-type-badge">{formType} Related</span>
              </div>
              <div className="pr-modal-topbar-right">
                <button className="pr-modal-print-btn" onClick={handlePrint} disabled={printing}>
                  {printing ? "⏳ Opening..." : "🖨️ Print / Save as PDF"}
                </button>
                <button className="pr-modal-close-btn" onClick={() => setShowPreview(false)} title="Close (Esc)">✕</button>
              </div>
            </div>

            <div className="pr-modal-body" style={{ padding: 0, display: "block" }}>
              <iframe
                title="Purchase request preview"
                srcDoc={buildDocument()}
                style={{ width: "100%", height: "100%", border: 0, display: "block" }}
              />
            </div>

          </div>
        </div>
      )}
    </div>
  );
}