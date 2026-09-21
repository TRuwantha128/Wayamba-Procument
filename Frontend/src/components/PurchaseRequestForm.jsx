import { useState, useEffect } from "react";
import universityLogo from "../assets/1.jpeg";
import "./PurchaseRequestForm.css";
import { dialog } from "../utils/dialog";

export default function PurchaseRequestForm({ requestData }) {
  const [showPreview, setShowPreview] = useState(false);
  const [printing, setPrinting] = useState(false);

  const purchaseRequestNo = requestData?.requestId
    ? String(requestData.requestId).replace(/^\d{4}-/, "")   // strip leading "YYYY-" → "FAS-CMIS-001"
    : "000";

  const items = requestData?.items || [];
  const totalQty = items.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
  const totalEstimatedCost = items.reduce(
    (sum, item) => sum + (Number(item.estimated_cost) || 0), 0
  );

  const formType = items.length > 0 && items[0].item_type === "IT" ? "IT" : "NON-IT";
  const isIT = formType === "IT";
  const formNo = isIT ? "WU/SU/01" : "WU/SU/02";
  const formTitle = isIT
    ? "PURCHASE REQUISITION FORM – IT RELATED ITEMS"
    : "PURCHASE REQUISITION FORM – NON-IT RELATED ITEMS";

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

  const getPrintStyles = () => `
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: 'Times New Roman', Times, serif;
      color: #000; background: white;
      font-size: 11pt; line-height: 1.4;
    }
    .page1, .page2 {
      width: 277mm; min-height: 190mm;
      padding: 8mm 10mm 8mm 10mm;
    }
    .page1 { page-break-after: always; }

    .p1-top { display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:1mm; }
    .p1-to { font-size:10.5pt; }
    .p1-uni { text-align:center; flex:1; }
    .p1-uni img { width:52px; height:52px; object-fit:contain; display:block; margin:0 auto 3px; }
    .p1-uni-name { font-size:14pt; font-weight:700; text-transform:uppercase; }
    .p1-formno { font-size:10.5pt; font-weight:700; text-align:right; }

    .p1-banner {
      text-align:center; font-size:13pt; font-weight:700;
      border:1.5px solid #000; padding:4px 6px; margin:2mm 0;
      text-transform:uppercase;
    }

    table.p1-meta { width:100%; border-collapse:collapse; }
    table.p1-meta th {
      border:1px solid #000; padding:3px 6px; font-size:10.5pt;
      font-weight:700; background:#eaecf5; text-align:left;
    }
    table.p1-meta td { border:1px solid #000; padding:4px 6px; font-size:10.5pt; }
    .no-top td { border-top:none; }

    .p1-grant { border:1px solid #000; border-top:none; padding:3px 6px; font-size:10.5pt; }

    .p1-items-lbl {
      font-weight:700; font-size:10.5pt;
      background:#000; color:#fff;
      padding:3px 6px; margin-top:2mm;
    }

    table.p1-items { width:100%; border-collapse:collapse; }
    table.p1-items th {
      border:1px solid #000; padding:3px 4px; font-size:9.5pt;
      font-weight:700; text-align:center; background:#eaecf5;
    }
    table.p1-items td {
      border:1px solid #000; padding:3px 4px; font-size:10pt; vertical-align:top;
    }
    table.p1-items .total-row td {
      background:#eaecf5 !important; font-weight:700; border-top:1.5px solid #000;
    }

    .p1-just { border:1px solid #000; padding:4px 6px; font-size:10.5pt; min-height:16mm; margin-top:2mm; }
    .p1-just-lbl { font-weight:700; margin-bottom:2px; }
    .p1-imp { font-size:10pt; font-weight:700; margin-top:2mm; }

    .p1-sig { display:flex; gap:10mm; margin-top:8mm; margin-bottom:6mm; }
    .p1-sig-col { flex:1; text-align:center; }
    .p1-sig-dotline {
      border-bottom:1px dotted #000; height:0; margin-bottom:4px;
      width:80%; margin-left:auto; margin-right:auto;
    }
    .p1-sig-title { font-size:10pt; font-weight:700; text-align:center; }

    table.p2-items { width:100%; border-collapse:collapse; }
    table.p2-items th {
      border:1px solid #000; padding:4px 6px; font-size:10pt;
      font-weight:700; text-align:center; background:#eaecf5;
    }
    table.p2-items td {
      border:1px solid #000; padding:4px 5px; font-size:10pt; vertical-align:top; height:24mm;
    }

    .p2-rec-box1 {
      border:1px solid #000;
      padding:5px 7px;
      min-height:20mm;
      margin-top:8mm;
    }
    .p2-rec-box1-title { font-size:11pt; font-weight:700; }

    .p2-rec-box2 {
      border:1px solid #000;
      border-top:none;
      padding:7px 7px 14px;
    }
    .p2-rec-note { font-size:10.5pt; font-style:italic; margin-bottom:8mm; }
    .p2-sig { display:flex; gap:16mm; margin-top:2mm; }
    .p2-sig-col { flex:1; }
    .p2-sig-num { font-size:10.5pt; margin-bottom:2px; text-align:left; }
    .p2-sig-role { font-size:10.5pt; line-height:1.6; text-align:left; padding-left:6px; }

    @page { margin:0; size:A4 landscape; }
  `;

  const buildPage1 = (logoDataUrl) => {
    const itemRows = items.map((item, idx) => `
      <tr>
        <td style="text-align:center">${idx + 1}</td>
        <td>${item.item_name || ""}${item.item_description ? `<br><em style="font-size:9pt;color:#444">${item.item_description}</em>` : ""}</td>
      
<td style="text-align:center">${item.existing_quantity ?? 0}</td>
        <td style="text-align:center">${item.quantity ?? ""}</td>
        <td style="text-align:right">Rs.${parseFloat(item.estimated_cost || 0).toFixed(2)}</td>
        <td>${item.specification_reference || ""}</td>
        <td>${item.drawing_reference || ""}</td>
      </tr>
    `).join("");

    return `
      <div class="page1">
        <div class="p1-top">
          <div class="p1-to">To: DB / SAB / AB-(LS)</div>
          <div class="p1-uni">
            ${logoDataUrl ? `<img src="${logoDataUrl}" alt="Logo"/>` : ""}
            <div class="p1-uni-name">Wayamba University of Sri Lanka</div>
          </div>
          <div class="p1-formno">FORM NO: ${formNo}</div>
        </div>

        <div class="p1-banner">${formTitle}</div>

        <table class="p1-meta">
          <thead>
            <tr>
              <th style="width:33%">Date</th>
              <th style="width:33%">Requisition No</th>
              <th>Faculty / Department</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>${formatDate(requestData.submittedDate || new Date().toISOString())}</td>
              <td>${purchaseRequestNo}</td>
              <td>${requestData.faculty
                ? `${requestData.faculty}${requestData.department ? " / " + requestData.department : ""}`
                : (requestData.department || "")}</td>
            </tr>
          </tbody>
        </table>

        <table class="p1-meta no-top">
          <tbody>
            <tr>
              <td style="width:50%"><strong>Requested By:</strong> ${requestData.requestedBy || ""}</td>
              <td><strong>Required Date:</strong> ${formatDate(requestData.requiredDate)}</td>
            </tr>
          </tbody>
        </table>

        <div class="p1-grant">
          <strong>Required funds are available in :</strong>&nbsp;
          ${requestData.fundingSource || "……………………………………………………"}
          &nbsp;<em style="font-size:9.5pt">(Capital Grant / Recurrent Grant / Research Grant / other please specify)</em>
        </div>
        <div class="p1-grant">
          <strong>Action Plan Reference- :</strong>&nbsp;
          ${requestData.actionPlanRef || "……………………………………………………………………………………………"}
        </div>

        <div class="p1-items-lbl">Items Requested &nbsp;<span style="font-weight:400;font-size:10pt">[Please use separate forms for different categories]</span></div>

        <table class="p1-items">
          <thead>
            <tr>
              <th style="width:26px">Item No</th>
              <th>Item &amp; Description</th>
              <th style="width:52px">Existing Qty</th>
              <th style="width:56px">Requested Qty</th>
              <th style="width:90px">Estimated Cost</th>
              <th style="width:90px">Specifications Reference</th>
              <th style="width:80px">Drawing Reference</th>
            </tr>
          </thead>
          <tbody>
            ${itemRows}
            <tr class="total-row">
              <td colspan="3"><strong>Total</strong></td>
              <td style="text-align:center"><strong>${totalQty}</strong></td>
              <td style="text-align:right"><strong>Rs.${totalEstimatedCost.toFixed(2)}</strong></td>
              <td colspan="2"></td>
            </tr>
          </tbody>
        </table>

        <div class="p1-just">
          <div class="p1-just-lbl">Justification : –</div>
          ${requestData.justification || ""}
        </div>

        <div class="p1-imp">Very important – Filling all the cages is mandatory.</div>

        <div class="p1-sig">
          <div class="p1-sig-col">
            <div class="p1-sig-dotline"></div>
            <div class="p1-sig-title">Head of Branch / Head of Dept.</div>
          </div>
          <div class="p1-sig-col">
            <div class="p1-sig-dotline"></div>
            <div class="p1-sig-title">Approved by Dean / Librarian / Registrar / Bursar</div>
          </div>
        </div>
      </div>
    `;
  };

  const buildPage2 = () => {
    const specItemRows = items.map((item, idx) => `
      <tr>
        <td style="text-align:center;width:32px">${idx + 1}</td>
        <td style="width:240px">${item.item_name || ""}${item.item_description ? `<br><em style="font-size:9pt;color:#444">${item.item_description}</em>` : ""}</td>
        <td>${item.technical_specifications || ""}</td>
      </tr>
    `).join("");

    return `
      <div class="page2">
        <table class="p2-items">
          <thead>
            <tr>
              <th style="width:32px">Item No.</th>
              <th style="width:240px">Item</th>
              <th>Specifications</th>
            </tr>
          </thead>
          <tbody>
            ${specItemRows}
          </tbody>
        </table>

        <div class="p2-rec-box1">
          <div class="p2-rec-box1-title">Recommendations for specifications :</div>
        </div>

        <div class="p2-rec-box2">
          <div class="p2-rec-note">Recommended / not recommended the above specifications</div>
          <div class="p2-sig">
            <div class="p2-sig-col">
              <div class="p2-sig-num">1. ………………………………………………………</div>
              <div class="p2-sig-role">Director / Computer Unit<br>Kuliyapitiya / Makandura</div>
            </div>
            <div class="p2-sig-col">
              <div class="p2-sig-num">2. ………………………………………………………</div>
              <div class="p2-sig-role">System Engineer<br>Kuliyapitiya / Makandura</div>
            </div>
          </div>
        </div>
      </div>
    `;
  };

  const openPrint = (logoDataUrl) => {
    const printWindow = window.open("", "_blank", "width=1400,height=900");
    if (!printWindow) {
      dialog.alert("Pop-up blocked. Please allow pop-ups for this site and try again.");
      setPrinting(false);
      return;
    }
    printWindow.document.write(`<!DOCTYPE html><html><head>
      <title>${formTitle} — ${purchaseRequestNo}</title>
      <style>${getPrintStyles()}</style>
    </head><body>
      ${buildPage1(logoDataUrl)}
      ${isIT ? buildPage2() : ""}
    </body></html>`);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => { printWindow.print(); setPrinting(false); }, 700);
  };

  const handlePrint = () => {
    setPrinting(true);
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

            <div className="pr-modal-body">

              {/* ══ PAGE 1 ══ */}
              <div className="pr-page pr-page--landscape">

                <div className="pr-hdr">
                  <div className="pr-hdr-left">To: DB / SAB / AB-(LS)</div>
                  <div className="pr-hdr-center">
                    <img src={universityLogo} alt="Logo" className="pr-logo" />
                    <h1>Wayamba University of Sri Lanka</h1>
                  </div>
                  <div className="pr-hdr-right">FORM NO: {formNo}</div>
                </div>

                <div className="pr-form-banner">{formTitle}</div>

                <table className="pr-meta-table">
                  <thead>
                    <tr><th>Date</th><th>Requisition No</th><th>Faculty / Department</th></tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>{formatDate(requestData.submittedDate || new Date().toISOString())}</td>
                      <td>{purchaseRequestNo}</td>
                      <td>{requestData.faculty
                        ? `${requestData.faculty}${requestData.department ? " / " + requestData.department : ""}`
                        : requestData.department || "—"}</td>
                    </tr>
                  </tbody>
                </table>

                <table className="pr-meta-table pr-meta-table--no-top">
                  <tbody>
                    <tr>
                      <td style={{ width: "50%" }}><strong>Requested By:</strong> {requestData.requestedBy || "—"}</td>
                      <td><strong>Required Date:</strong> {formatDate(requestData.requiredDate)}</td>
                    </tr>
                  </tbody>
                </table>

                <div className="pr-grant-row">
                  <strong>Required funds are available in :</strong>&nbsp;
                  {requestData.fundingSource || <span className="pr-blank-line" />}
                  <span className="pr-grant-hint"> (Capital Grant / Recurrent Grant / Research Grant / other please specify)</span>
                </div>
                <div className="pr-grant-row pr-grant-row--no-top">
                  <strong>Action Plan Reference- :</strong>&nbsp;
                  {requestData.actionPlanRef || <span className="pr-blank-line pr-blank-line--long" />}
                </div>

                <div className="pr-section-label">
                  Items Requested&nbsp;
                  <span className="pr-section-label-hint">[Please use separate forms for different categories]</span>
                </div>

                <table className="pr-items-table">
                  <thead>
                    <tr>
                      <th style={{ width: "30px" }}>Item No</th>
                      <th>Item &amp; Description</th>
                      <th style={{ width: "52px" }}>Existing Qty</th>
                      <th style={{ width: "56px" }}>Requested Qty</th>
                      <th style={{ width: "90px" }}>Estimated Cost</th>
                      <th style={{ width: "88px" }}>Specifications Reference</th>
                      <th style={{ width: "72px" }}>Drawing Reference</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((item, idx) => (
                      <tr key={idx}>
                        <td style={{ textAlign: "center" }}>{idx + 1}</td>
                        <td>
                          <strong>{item.item_name || "—"}</strong>
                          {item.item_description && <div className="pr-item-desc">{item.item_description}</div>}
                        </td>
                     
<td style={{ textAlign: "center" }}>{item.existing_quantity ?? 0}</td>
                        <td style={{ textAlign: "center" }}>{item.quantity ?? "—"}</td>
                        <td style={{ textAlign: "right" }}>Rs.{parseFloat(item.estimated_cost || 0).toFixed(2)}</td>
                        <td>{item.specification_reference || "—"}</td>
                        <td>{item.drawing_reference || "—"}</td>
                      </tr>
                    ))}
                    <tr className="pr-total-row">
                      <td colSpan={3}><strong>Total</strong></td>
                      <td style={{ textAlign: "center" }}><strong>{totalQty}</strong></td>
                      <td style={{ textAlign: "right" }}><strong>Rs.{totalEstimatedCost.toFixed(2)}</strong></td>
                      <td colSpan={2}></td>
                    </tr>
                  </tbody>
                </table>

                <div className="pr-justification">
                  <div className="pr-justification-label">Justification : –</div>
                  <div className="pr-justification-text">{requestData.justification || ""}</div>
                </div>

                <div className="pr-important-note">Very important – Filling all the cages is mandatory.</div>

                <div className="pr-signature">
                  <div className="pr-sig-row">
                    <div className="pr-sig-col pr-sig-col--dotted">
                      <div className="pr-sig-dotline" />
                      <div className="pr-sig-title">Head of Branch / Head of Dept.</div>
                    </div>
                    <div className="pr-sig-col pr-sig-col--dotted">
                      <div className="pr-sig-dotline" />
                      <div className="pr-sig-title">Approved by Dean / Librarian / Registrar / Bursar</div>
                    </div>
                  </div>
                </div>

              </div>
              {/* ══ END PAGE 1 ══ */}

              {/* ══ PAGE 2 ══ */}
               {isIT && (
                <div className="pr-page pr-page--landscape pr-page--p2">

                <table className="pr-spec-table">
                  <thead>
                    <tr>
                      <th style={{ width: "32px" }}>Item No.</th>
                      <th style={{ width: "220px" }}>Item</th>
                      <th>Specifications</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((item, idx) => (
                      <tr key={idx} className="pr-spec-item-row">
                        <td style={{ textAlign: "center" }}>{idx + 1}</td>
                        <td>
                          <strong>{item.item_name || ""}</strong>
                          {item.item_description && <div className="pr-item-desc">{item.item_description}</div>}
                        </td>
                        <td>{item.technical_specifications || ""}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                <div className="pr-p2-box1">
                  <div className="pr-p2-box1-title">Recommendations for specifications :</div>
                </div>

                <div className="pr-p2-box2">
                  <div className="pr-p2-rec-note">Recommended / not recommended the above specifications</div>
                  <div className="pr-p2-sig">
                    <div className="pr-p2-sig-col">
                      <div className="pr-p2-sig-num">1. ………………………………………………………</div>
                      <div className="pr-p2-sig-role">Director / Computer Unit<br />Kuliyapitiya / Makandura</div>
                    </div>
                    <div className="pr-p2-sig-col">
                      <div className="pr-p2-sig-num">2. ………………………………………………………</div>
                      <div className="pr-p2-sig-role">System Engineer<br />Kuliyapitiya / Makandura</div>
                    </div>
                  </div>
                </div>

              </div>)}
              {/* ══ END PAGE 2 ══ */}

            </div>
          </div>
        </div>
      )}
    </div>
  );
}