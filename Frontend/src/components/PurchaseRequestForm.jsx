import { useState, useEffect } from "react";
import universityLogo from "../assets/1.jpeg";
import "./PurchaseRequestForm.css";

export default function PurchaseRequestForm({ requestData }) {
  const [showPreview, setShowPreview] = useState(false);
  const [printing, setPrinting] = useState(false);

  const purchaseRequestNo = `PR-${requestData?.requestId || "000"}`;

  const items = requestData?.items || [];
  const totalQty = items.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
  const totalEstimatedCost = items.reduce(
    (sum, item) => sum + (Number(item.estimated_cost) || 0),
    0
  );

  // Lock body scroll when modal is open
  useEffect(() => {
    if (showPreview) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => { document.body.style.overflow = ""; };
  }, [showPreview]);

  // Close on Escape key
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") setShowPreview(false); };
    if (showPreview) window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showPreview]);

  const formatDate = (dateString) => {
    if (!dateString) return "";
    return new Date(dateString).toLocaleDateString("en-GB", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  };

  const getPrintStyles = () => `
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: 'Times New Roman', Times, serif;
      color: #111;
      background: white;
      padding: 48px 56px;
      font-size: 13pt;
      line-height: 1.7;
    }
    .letter-header-block {
      display: flex; flex-direction: column; align-items: center; justify-content: center;
      padding-bottom: 14px; border-bottom: 2px solid #1a3a6e; margin-bottom: 6px;
      text-align: center;
    }
    .letter-header-block img { width: 80px; height: 80px; object-fit: contain; margin-bottom: 8px; }
    .uni-name { font-size: 16pt; font-weight: 700; color: #1a3a6e; letter-spacing: 0.4px; }
    .uni-sub { font-size: 10pt; color: #555; margin-top: 4px; }
    .header-underline { border: none; border-top: 1px solid #1a3a6e; margin-bottom: 20px; }
    .ref-date { display: flex; justify-content: space-between; margin-bottom: 22px; font-size: 11pt; }
    .info-box { border: 1px solid #b0b8cc; border-radius: 4px; margin: 18px 0; overflow: hidden; }
    .info-box-title {
      background: #1a3a6e; color: white;
      font-size: 10pt; font-weight: 700; letter-spacing: 0.8px;
      text-transform: uppercase; padding: 6px 12px;
    }
    .info-grid { display: grid; grid-template-columns: 200px 1fr; }
    .info-grid .ig-label {
      padding: 7px 12px; font-weight: 700; font-size: 11pt;
      border-bottom: 1px solid #dde; background: #f3f5f9; color: #1a3a6e;
    }
    .info-grid .ig-value {
      padding: 7px 12px; font-size: 11pt;
      border-bottom: 1px solid #dde; border-left: 1px solid #dde;
    }
    .items-table { width: 100%; border-collapse: collapse; font-size: 11pt; }
    .items-table th {
      background: #1a3a6e; color: white;
      padding: 8px 10px; text-align: left; font-weight: 700; font-size: 10pt;
    }
    .items-table td { padding: 7px 10px; border-bottom: 1px solid #dde; vertical-align: top; }
    .items-table tbody tr:nth-child(even) td { background: #f5f7fb; }
    .items-table .total-row td { background: #e8edf5 !important; font-weight: 700; border-top: 2px solid #1a3a6e; }
    .compliance-text { margin-top: 28px; font-size: 11pt; font-style: italic; color: #333; }
    .sig-block { margin-top: 40px; }
    .sig-row { display: flex; justify-content: space-between; gap: 40px; margin-top: 10px; }
    .sig-col { flex: 1; }
    .sig-line { border-bottom: 1.5px solid #333; width: 240px; height: 50px; margin-bottom: 6px; }
    .sig-name { font-size: 11pt; font-weight: 700; color: #1a3a6e; width: 220px; text-align: center; }
    .sig-title { font-size: 10pt; color: #333; margin-top: 2px; width: 220px; text-align: center; }
    .sig-subtitle { font-size: 10pt; color: #444; width: 220px; text-align: center; }
    @page { margin: 0; size: A4; }
    @media print { body { padding: 28px 36px; } }
  `;

  const buildPurchaseRequestHTML = (logoDataUrl) => {
    const itemRows = items
      .map(
        (item, idx) => `
      <tr>
        <td style="text-align:center">${idx + 1}</td>
        <td>${item.item_name || "—"}</td>
        <td style="text-align:center">${item.quantity ?? "—"}</td>
        <td>${item.technical_specifications || "—"}</td>
        <td style="text-align:right">Rs.${parseFloat(item.estimated_cost || 0).toFixed(2)}</td>
      </tr>
    `
      )
      .join("");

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
        <span><strong>Purchase Request No:</strong> ${purchaseRequestNo}</span>
        <span><strong>Date:</strong> ${formatDate(new Date().toISOString())}</span>
      </div>
      <div class="info-box">
        <div class="info-box-title">1. Request Information</div>
        <div class="info-grid">
          <div class="ig-label">Request ID</div><div class="ig-value">${requestData.requestId}</div>
          <div class="ig-label">Requested By</div><div class="ig-value">${requestData.requestedBy}</div>
          <div class="ig-label">Department</div><div class="ig-value">${requestData.department}</div>
          <div class="ig-label">Funding Source</div><div class="ig-value">${requestData.fundingSource}</div>
          <div class="ig-label">Submission Date</div><div class="ig-value">${formatDate(requestData.submittedDate)}</div>
          <div class="ig-label">Required Date</div><div class="ig-value">${formatDate(requestData.requiredDate)}</div>
        </div>
      </div>
      <div class="info-box">
        <div class="info-box-title">2. Items &amp; Technical Specifications</div>
        <table class="items-table">
          <thead>
            <tr>
              <th style="width:40px">#</th>
              <th>Item Description</th>
              <th style="width:70px;text-align:center">Qty</th>
              <th>Technical Specifications</th>
              <th style="width:120px;text-align:right">Estimated Cost</th>
            </tr>
          </thead>
          <tbody>
            ${itemRows}
            <tr class="total-row">
              <td colspan="2"><strong>Total</strong></td>
              <td style="text-align:center"><strong>${totalQty}</strong></td>
              <td></td>
              <td style="text-align:right"><strong>Rs.${totalEstimatedCost.toFixed(2)}</strong></td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="compliance-text">
        This purchase request is prepared for procurement in accordance with the
        Wayamba University of Sri Lanka procurement procedures.
      </p>
      <div class="sig-block">
        <div class="sig-row">
          <div class="sig-col">
            <div class="sig-line"></div>
            <div class="sig-name">${requestData.requestedBy}</div>
            <div class="sig-title">Prepared by (Requesting Officer)</div>
          </div>
          <div class="sig-col">
            <div class="sig-line"></div>
            <div class="sig-title">Approved by</div>
            <div class="sig-subtitle"><strong>Director / Deputy Registrar</strong></div>
            <div class="sig-subtitle">Procurement Department</div>
          </div>
        </div>
      </div>
    `;
  };

  const openPrint = (logoDataUrl) => {
    const printWindow = window.open("", "_blank", "width=960,height=800");
    if (!printWindow) {
      alert("Pop-up blocked. Please allow pop-ups for this site and try again.");
      setPrinting(false);
      return;
    }
    printWindow.document.write(`<!DOCTYPE html><html><head>
      <title>Purchase Request — ${purchaseRequestNo}</title>
      <style>${getPrintStyles()}</style>
    </head><body>${buildPurchaseRequestHTML(logoDataUrl)}</body></html>`);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => {
      printWindow.print();
      setPrinting(false);
    }, 700);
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
      <button
        className="btn-purchase-request"
        onClick={() => setShowPreview(true)}
      >
        📋 Purchase Request
      </button>

      {showPreview && (
        <div className="pr-modal-overlay" onClick={(e) => { if (e.target === e.currentTarget) setShowPreview(false); }}>
          <div className="pr-modal">

            {/* Modal top bar */}
            <div className="pr-modal-topbar">
              <div className="pr-modal-topbar-left">
                <span className="pr-modal-title">Purchase Request Preview</span>
                <span className="pr-modal-ref">{purchaseRequestNo}</span>
              </div>
              <div className="pr-modal-topbar-right">
                <button
                  className="pr-modal-print-btn"
                  onClick={handlePrint}
                  disabled={printing}
                >
                  {printing ? "⏳ Opening..." : "🖨️ Print / Save as PDF"}
                </button>
                <button className="pr-modal-close-btn" onClick={() => setShowPreview(false)} title="Close (Esc)">
                  ✕
                </button>
              </div>
            </div>

            {/* Scrollable document area */}
            <div className="pr-modal-body">
              <div className="pr-page">

                {/* University header */}
                <div className="pr-header">
                  <img src={universityLogo} alt="University Logo" className="pr-logo" />
                  <div className="pr-header-text">
                    <h1>WAYAMBA UNIVERSITY OF SRI LANKA</h1>
                    <p>Procurement Department — Supply Branch</p>
                  </div>
                </div>
                <hr className="pr-header-line" />

                {/* Ref + Date */}
                <div className="pr-ref-date">
                  <span><strong>Purchase Request No:</strong> {purchaseRequestNo}</span>
                  <span><strong>Date:</strong> {formatDate(new Date().toISOString())}</span>
                </div>

                {/* Section 1 */}
                <div className="pr-section">
                  <div className="pr-section-title">1. Request Information</div>
                  <table className="pr-info-table">
                    <tbody>
                      <tr><td className="pr-info-label">Request ID</td><td>{requestData.requestId}</td></tr>
                      <tr><td className="pr-info-label">Requested By</td><td>{requestData.requestedBy}</td></tr>
                      <tr><td className="pr-info-label">Department</td><td>{requestData.department}</td></tr>
                      <tr><td className="pr-info-label">Funding Source</td><td>{requestData.fundingSource}</td></tr>
                      <tr><td className="pr-info-label">Submission Date</td><td>{formatDate(requestData.submittedDate)}</td></tr>
                      <tr><td className="pr-info-label">Required Date</td><td>{formatDate(requestData.requiredDate)}</td></tr>
                    </tbody>
                  </table>
                </div>

                {/* Section 2 */}
                <div className="pr-section">
                  <div className="pr-section-title">2. Items &amp; Technical Specifications</div>
                  <table className="pr-items-table">
                    <thead>
                      <tr>
                        <th style={{ width: "40px" }}>#</th>
                        <th>Item Description</th>
                        <th style={{ width: "70px", textAlign: "center" }}>Qty</th>
                        <th>Technical Specifications</th>
                        <th style={{ width: "130px", textAlign: "right" }}>Estimated Cost</th>
                      </tr>
                    </thead>
                    <tbody>
                      {items.map((item, idx) => (
                        <tr key={idx}>
                          <td style={{ textAlign: "center" }}>{idx + 1}</td>
                          <td>{item.item_name}</td>
                          <td style={{ textAlign: "center" }}>{item.quantity}</td>
                          <td>{item.technical_specifications || "—"}</td>
                          <td style={{ textAlign: "right" }}>Rs.{parseFloat(item.estimated_cost).toFixed(2)}</td>
                        </tr>
                      ))}
                      <tr className="pr-total-row">
                        <td colSpan="2"><strong>Total</strong></td>
                        <td style={{ textAlign: "center" }}><strong>{totalQty}</strong></td>
                        <td></td>
                        <td style={{ textAlign: "right" }}><strong>Rs.{totalEstimatedCost.toFixed(2)}</strong></td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* Compliance */}
                <div className="pr-compliance">
                  This purchase request is prepared for procurement in accordance with the
                  Wayamba University of Sri Lanka procurement procedures.
                </div>

                {/* Signatures */}
                <div className="pr-signature">
                  <div className="pr-sig-row">
                    <div className="pr-sig-col">
                      <div className="pr-sig-line"></div>
                      <div className="pr-sig-name">{requestData.requestedBy}</div>
                      <div className="pr-sig-title">Prepared by (Requesting Officer)</div>
                    </div>
                    <div className="pr-sig-col">
                      <div className="pr-sig-line"></div>
                      <div className="pr-sig-title">Approved by</div>
                      <div className="pr-sig-subtitle"><strong>Director / Deputy Registrar</strong></div>
                      <div className="pr-sig-subtitle">Procurement Department</div>
                    </div>
                  </div>
                </div>

              </div>
            </div>

          </div>
        </div>
      )}
    </div>
  );
}