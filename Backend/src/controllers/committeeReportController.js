import { committeeReportService } from "../services/committeeReportService.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { fileURLToPath } from "url";
import path from "path";
import fs from "fs";
import { committeeReportRepository } from "../repositories/committeeReportRepository.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const getLogoBase64 = () => {
  const candidates = [
    path.join(__dirname, "../../uploads/logo.jpeg"),
    path.join(__dirname, "../../uploads/logo.jpg"),
    path.join(__dirname, "../../uploads/1.jpeg"),
    path.join(__dirname, "../../../Frontend/src/assets/1.jpeg"),
    path.join(__dirname, "../../Frontend/src/assets/1.jpeg"),
  ];
  for (const p of candidates) {
    try {
      if (fs.existsSync(p)) {
        return `data:image/jpeg;base64,${fs.readFileSync(p).toString("base64")}`;
      }
    } catch {}
  }
  return null;
};

export const committeeReportController = {
  generateReport: asyncHandler(async (req, res) => {
    const result = await committeeReportService.generateCommitteeReport(
      req.user,
      Number(req.params.scheduleId)
    );
    res.status(201).json({
      data: result,
      message: "Committee report generated successfully",
    });
  }),

  getReport: asyncHandler(async (req, res) => {
    const result = await committeeReportService.getCommitteeReport(
      req.user,
      Number(req.params.scheduleId)
    );
    res.json({ data: result });
  }),

  downloadReportHtml: asyncHandler(async (req, res) => {
    const result = await committeeReportService.getReportAsJson(
      req.user,
      Number(req.params.scheduleId)
    );

    const d = result.data;
    const logoBase64 = getLogoBase64();

    const committeeColor = d.committeeType === "MAJOR" ? "#92400e" : "#1d4ed8";
    const committeeBg   = d.committeeType === "MAJOR" ? "#fef3c7" : "#dbeafe";

    const fmtDate = (v) => v
      ? new Date(v).toLocaleDateString("en-GB", { day: "2-digit", month: "long", year: "numeric" })
      : "—";

    const recommendedRows = (d.recommendedSuppliers || []).map(s => `
      <tr>
        <td>${s.supplierName}</td>
        <td>${s.itemName}</td>
        <td style="text-align:center">${s.quantity}</td>
        <td style="text-align:right">Rs. ${parseFloat(s.unitPrice).toFixed(2)}</td>
        <td style="text-align:right">Rs. ${parseFloat(s.totalPrice).toFixed(2)}</td>
      </tr>`).join("");

    const supplierTotalRows = (d.supplierTotals || []).map(s => `
      <tr>
        <td>${s.supplierName}</td>
        <td style="text-align:right">Rs. ${parseFloat(s.total).toFixed(2)}</td>
      </tr>`).join("");

    const rejectedRows = (d.rejectedSuppliers || []).map(s => `
      <tr>
        <td>${s.supplierName}</td>
        <td>${s.itemName}</td>
        <td>${s.status}</td>
        <td>${s.remarks}</td>
      </tr>`).join("");

    const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8"/>
  <title>Committee Report — ${d.jobNumber}</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: 'Times New Roman', Times, serif;
      color: #111;
      background: #f0f2f5;
      padding: 40px 24px;
      font-size: 13pt;
      line-height: 1.7;
    }

    .page {
      background: white;
      max-width: 860px;
      margin: 0 auto;
      padding: 48px 56px;
      box-shadow: 0 4px 32px rgba(0,0,0,0.15);
      border-radius: 4px;
    }

    /* ── Header ── */
    .letter-header-block {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding-bottom: 14px;
      border-bottom: 2px solid #1a3a6e;
      margin-bottom: 6px;
      text-align: center;
    }
    .letter-header-block img {
      width: 80px; height: 80px;
      object-fit: contain; margin-bottom: 8px;
    }
    .logo-placeholder {
      width: 80px; height: 80px;
      background: #1a3a6e; border-radius: 50%;
      display: flex; align-items: center; justify-content: center;
      color: white; font-weight: 700; font-size: 20px;
      margin-bottom: 8px;
    }
    .uni-name {
      font-size: 16pt; font-weight: 700;
      color: #1a3a6e; letter-spacing: 0.4px;
    }
    .uni-sub { font-size: 10pt; color: #555; margin-top: 4px; }
    .header-underline {
      border: none; border-top: 1px solid #1a3a6e;
      margin-bottom: 20px;
    }

    /* ── Job number + committee badge row ── */
    .ref-row {
      display: flex; justify-content: space-between;
      align-items: flex-start; margin-bottom: 22px; font-size: 11pt;
    }
    .ref-left .doc-title {
      font-size: 13pt; font-weight: 700; color: #1a3a6e; margin-bottom: 4px;
    }
    .ref-left .doc-sub { font-size: 10pt; color: #555; }
    .ref-right { text-align: right; }
    .job-number { font-size: 16pt; font-weight: 700; color: #1a3a6e; }
    .committee-badge {
      display: inline-block; padding: 3px 14px; border-radius: 20px;
      font-weight: 600; font-size: 10pt; margin-top: 6px;
      background: ${committeeBg}; color: ${committeeColor};
    }

    /* ── Info box (section) ── */
    .info-box {
      border: 1px solid #b0b8cc; border-radius: 4px;
      margin-bottom: 22px; overflow: hidden;
    }
    .info-box-title {
      background: #1a3a6e; color: white;
      font-size: 10pt; font-weight: 700;
      letter-spacing: 0.8px; text-transform: uppercase;
      padding: 6px 12px;
    }
    .info-grid {
      display: grid; grid-template-columns: 220px 1fr;
    }
    .ig-label {
      padding: 7px 12px; font-weight: 700; font-size: 11pt;
      border-bottom: 1px solid #dde; background: #f3f5f9; color: #1a3a6e;
    }
    .ig-value {
      padding: 7px 12px; font-size: 11pt;
      border-bottom: 1px solid #dde; border-left: 1px solid #dde;
    }
    .ig-label:last-of-type, .ig-value:last-child { border-bottom: none; }

    /* ── Tables ── */
    .data-table {
      width: 100%; border-collapse: collapse; font-size: 11pt;
    }
    .data-table th {
      background: #1a3a6e; color: white;
      padding: 8px 10px; text-align: left;
      font-weight: 700; font-size: 10pt;
    }
    .data-table td {
      padding: 7px 10px; border-bottom: 1px solid #dde;
      vertical-align: middle;
    }
    .data-table tbody tr:nth-child(even) td { background: #f5f7fb; }
    .data-table .total-row td {
      background: #e8edf5 !important;
      font-weight: 700; border-top: 2px solid #1a3a6e;
    }

    /* ── Grand total box ── */
    .grand-total {
      background: #f0fdf4; border: 2px solid #86efac;
      border-radius: 8px; padding: 14px 18px; margin-top: 14px;
      display: flex; justify-content: space-between; align-items: center;
    }
    .grand-total-label { font-size: 12pt; color: #166534; font-weight: 600; }
    .grand-total-amount { font-size: 18pt; font-weight: 700; color: #15803d; }

    /* ── Empty ── */
    .empty { color: #94a3b8; font-style: italic; padding: 12px 0; font-size: 11pt; }

    /* ── Signature ── */
    .sig-block { margin-top: 48px; }
    .sig-row {
      display: flex; justify-content: space-between; gap: 40px; margin-top: 10px;
    }
    .sig-col { flex: 1; }
    .sig-line {
      border-bottom: 1.5px solid #333; width: 240px; height: 50px; margin-bottom: 6px;
    }
    .sig-name { font-size: 11pt; font-weight: 700; color: #1a3a6e; }
    .sig-title { font-size: 10pt; color: #333; margin-top: 2px; }
    .sig-subtitle { font-size: 10pt; color: #444; }

    /* ── Footer ── */
    .footer {
      margin-top: 40px; border-top: 1px solid #dde;
      padding-top: 12px; display: flex;
      justify-content: space-between; font-size: 10pt; color: #94a3b8;
      font-family: Arial, sans-serif;
    }

    @page { margin: 0; size: A4; }
    @media print {
      body { background: white; padding: 0; }
      .page { box-shadow: none; padding: 28px 36px; }
      .data-table th,
      .info-box-title,
      .data-table .total-row td {
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }
    }
  </style>
</head>
<body>
<div class="page">

  <!-- University Header -->
  <div class="letter-header-block">
    ${logoBase64
      ? `<img src="${logoBase64}" alt="Wayamba University" />`
      : `<div class="logo-placeholder">WU</div>`}
    <div>
      <div class="uni-name">WAYAMBA UNIVERSITY OF SRI LANKA</div>
      <div class="uni-sub">Procurement Department &mdash; Supply Branch</div>
    </div>
  </div>
  <hr class="header-underline" />

  <!-- Job Number + Committee Badge -->
  <div class="ref-row">
    <div class="ref-left">
      <div class="doc-title">Procurement Committee Report</div>
      <div class="doc-sub">Technical Evaluation Committee &mdash; Official Document</div>
    </div>
    <div class="ref-right">
      <div class="job-number">${d.jobNumber}</div>
      <div class="committee-badge">${d.committeeType || "MINOR"} Committee</div>
    </div>
  </div>

  <!-- Report Information -->
  <div class="info-box">
    <div class="info-box-title">1. Report Information</div>
    <div class="info-grid">
      <div class="ig-label">Procurement Method</div>
      <div class="ig-value">${d.procurementMethod || "—"}</div>
      <div class="ig-label">TEC Decision</div>
      <div class="ig-value">${d.status || "—"}</div>
      <div class="ig-label">Requester</div>
      <div class="ig-value">${d.requesterName || "—"}</div>
      <div class="ig-label">Requester Email</div>
      <div class="ig-value">${d.requesterEmail || "—"}</div>
      <div class="ig-label">Decided By</div>
      <div class="ig-value">${d.decidedBy || "—"}</div>
      <div class="ig-label">Decided At</div>
      <div class="ig-value">${fmtDate(d.decidedAt)}</div>
      <div class="ig-label">Decision Notes</div>
      <div class="ig-value">${d.decisionNotes || "—"}</div>
      <div class="ig-label">Generated At</div>
      <div class="ig-value">${fmtDate(d.generatedAt)}</div>
    </div>
  </div>

  <!-- Recommended Suppliers -->
  <div class="info-box">
    <div class="info-box-title">2. Recommended Suppliers</div>
    ${recommendedRows
      ? `<table class="data-table">
          <thead>
            <tr>
              <th>Supplier</th><th>Item</th>
              <th style="text-align:center">Qty</th>
              <th style="text-align:right">Unit Price</th>
              <th style="text-align:right">Total Price</th>
            </tr>
          </thead>
          <tbody>${recommendedRows}</tbody>
        </table>`
      : `<p class="empty" style="padding:12px">No recommended suppliers.</p>`}
  </div>

  <!-- Total Per Supplier -->
  <div class="info-box">
    <div class="info-box-title">3. Total Amount Per Supplier</div>
    ${supplierTotalRows
      ? `<table class="data-table">
          <thead>
            <tr>
              <th>Supplier</th>
              <th style="text-align:right">Total Amount</th>
            </tr>
          </thead>
          <tbody>${supplierTotalRows}</tbody>
        </table>`
      : `<p class="empty" style="padding:12px">—</p>`}
    <div class="grand-total" style="margin:14px">
      <span class="grand-total-label">Total Amount of Job</span>
      <span class="grand-total-amount">Rs. ${parseFloat(d.totalAmountJob || 0).toFixed(2)}</span>
    </div>
  </div>

  <!-- Rejected Suppliers -->
  <div class="info-box">
    <div class="info-box-title">4. Rejected / Other Suppliers</div>
    ${rejectedRows
      ? `<table class="data-table">
          <thead>
            <tr>
              <th>Supplier</th><th>Item</th><th>Status</th><th>Remarks</th>
            </tr>
          </thead>
          <tbody>${rejectedRows}</tbody>
        </table>`
      : `<p class="empty" style="padding:12px">No rejected suppliers.</p>`}
  </div>

  <!-- Compliance note -->
  <p style="margin-top:1.5rem; font-size:11pt; font-style:italic; color:#333; line-height:1.6">
    This committee report is prepared in accordance with the Wayamba University of Sri Lanka
    procurement procedures. All decisions recorded herein are final pending higher authority approval.
  </p>

  <!-- Signatures -->
  <div class="sig-block">
    <div class="sig-row">
      <div class="sig-col">
        <div class="sig-line"></div>
        <div class="sig-name">${d.decidedBy || "TEC Board"}</div>
        <div class="sig-title">TEC Board Decision</div>
        <div class="sig-subtitle">Technical Evaluation Committee</div>
      </div>
      <div class="sig-col">
        <div class="sig-line"></div>
        <div class="sig-title">Approved by</div>
        <div class="sig-subtitle"><strong>${d.committeeType || "MINOR"} Committee</strong></div>
        <div class="sig-subtitle">Procurement Committee</div>
      </div>
    </div>
  </div>

  <!-- Footer -->
  <div class="footer">
    <span>Wayamba University of Sri Lanka &mdash; Procurement System</span>
    <span>Report: ${d.jobNumber} &mdash; Generated ${fmtDate(d.generatedAt)}</span>
  </div>

</div>
</body>
</html>`;

    res.setHeader("Content-Type", "text/html");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="committee-report-${d.jobNumber}.html"`
    );
    res.send(html);
  }),

  getPendingForCommittee: asyncHandler(async (req, res) => {
    const result = await committeeReportService.getPendingForCommittee(req.user);
    res.json({ data: result });
  }),

  getCommitteeApprovalDetail: asyncHandler(async (req, res) => {
    const result = await committeeReportService.getCommitteeApprovalDetail(
      req.user,
      Number(req.params.approvalId)
    );
    res.json({ data: result });
  }),

  submitCommitteeDecision: asyncHandler(async (req, res) => {
    const { decision, notes } = req.body;
    const result = await committeeReportService.submitCommitteeDecision(
      req.user,
      Number(req.params.approvalId),
      decision,
      notes
    );
    res.json({ data: result, message: "Decision submitted successfully" });
  }),
  getCommitteeApprovedForPO: asyncHandler(async (req, res) => {
  const result = await committeeReportService.getCommitteeApprovedForPO(req.user);
  res.json({ data: result });
}),
generatePurchaseOrders: asyncHandler(async (req, res) => {
  const result = await committeeReportService.generatePurchaseOrders(
    req.user,
    Number(req.params.jobId),
    req.body
  );
  res.status(201).json({
    data: result,
    message: "Purchase Orders generated successfully",
  });
}),

downloadPurchaseOrder: asyncHandler(async (req, res) => {
  const pos = await committeeReportRepository.getPurchaseOrdersByJob(
    Number(req.params.jobId)
  );
  if (!pos.length) {
    return res.status(404).json({ message: "No purchase orders found" });
  }

  const logoBase64 = getLogoBase64();
  const fmtDate = (v) => v
    ? new Date(v).toLocaleDateString("en-GB", { day: "2-digit", month: "long", year: "numeric" })
    : "—";

  const allPoHtml = pos.map((po) => {
    const items = typeof po.items === "string" ? JSON.parse(po.items) : po.items;
    const itemRows = items.map((it) => `
      <tr>
        <td>${it.itemName}</td>
        <td style="text-align:center">${it.quantity}</td>
        <td style="text-align:right">Rs. ${parseFloat(it.unitPrice || 0).toFixed(2)}</td>
        <td style="text-align:right">Rs. ${parseFloat(it.totalPrice || 0).toFixed(2)}</td>
      </tr>`).join("");

    return `
    <div class="page">
      <div class="letter-header-block">
        ${logoBase64
          ? `<img src="${logoBase64}" alt="Wayamba University" />`
          : `<div class="logo-placeholder">WU</div>`}
        <div>
          <div class="uni-name">WAYAMBA UNIVERSITY OF SRI LANKA</div>
          <div class="uni-sub">Procurement Department — Supply Branch</div>
        </div>
      </div>
      <hr class="header-underline" />
      <div class="ref-row">
        <div class="ref-left">
          <div class="doc-title">PURCHASE ORDER</div>
          <div class="doc-sub">Official Procurement Document</div>
        </div>
        <div class="ref-right">
          <div class="po-number">${po.po_number}</div>
          <div class="po-date">Date: ${fmtDate(po.created_at)}</div>
        </div>
      </div>
      <div class="info-box">
        <div class="info-box-title">1. Supplier Details</div>
        <div class="info-grid">
          <div class="ig-label">To (Supplier)</div>
          <div class="ig-value"><strong>${po.supplier_name}</strong></div>
          <div class="ig-label">Email</div>
          <div class="ig-value">${po.supplier_email || "—"}</div>
          <div class="ig-label">Address</div>
          <div class="ig-value">${po.supplier_address || "—"}</div>
        </div>
      </div>
      <div class="info-box">
        <div class="info-box-title">2. Order Information</div>
        <div class="info-grid">
          <div class="ig-label">PO Number</div>
          <div class="ig-value">${po.po_number}</div>
          <div class="ig-label">Requesting Office</div>
          <div class="ig-value">${po.requesting_office}</div>
          <div class="ig-label">Delivery Location</div>
          <div class="ig-value">${po.delivery_location}</div>
          <div class="ig-label">Delivery Deadline</div>
          <div class="ig-value">${fmtDate(po.delivery_deadline)}</div>
          <div class="ig-label">Payment Terms</div>
          <div class="ig-value">${po.payment_terms}</div>
        </div>
      </div>
      <div class="info-box">
        <div class="info-box-title">3. Item Details</div>
        <table class="data-table">
          <thead>
            <tr>
              <th>Item Description</th>
              <th style="text-align:center">Qty</th>
              <th style="text-align:right">Unit Price</th>
              <th style="text-align:right">Total Price</th>
            </tr>
          </thead>
          <tbody>${itemRows}</tbody>
          <tfoot>
            <tr class="total-row">
              <td colspan="3" style="text-align:right;font-weight:700">Total Amount</td>
              <td style="text-align:right;font-weight:700">Rs. ${parseFloat(po.total_amount).toFixed(2)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      ${po.notes ? `
      <div class="info-box">
        <div class="info-box-title">4. Additional Notes</div>
        <div style="padding:12px 16px;font-size:11pt">${po.notes}</div>
      </div>` : ""}
      <div class="sig-block">
        <div class="sig-row">
          <div class="sig-col">
            <div class="sig-line"></div>
            <div class="sig-title">Authorized by</div>
            <div class="sig-subtitle">Supply Branch</div>
            <div class="sig-subtitle">Wayamba University of Sri Lanka</div>
          </div>
          <div class="sig-col">
            <div class="sig-line"></div>
            <div class="sig-title">Received by</div>
            <div class="sig-subtitle">${po.supplier_name}</div>
          </div>
        </div>
      </div>
      <div class="footer">
        <span>Wayamba University of Sri Lanka — Procurement System</span>
        <span>${po.po_number} — Generated ${fmtDate(po.created_at)}</span>
      </div>
    </div>`;
  }).join('<div style="page-break-after:always"></div>');

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8"/>
  <title>Purchase Orders</title>
  <style>
    * { margin:0; padding:0; box-sizing:border-box; }
    body { font-family:'Times New Roman',Times,serif; color:#111; background:#f0f2f5; padding:40px 24px; font-size:13pt; line-height:1.7; }
    .page { background:white; max-width:860px; margin:0 auto 40px; padding:48px 56px; box-shadow:0 4px 32px rgba(0,0,0,0.15); border-radius:4px; }
    .letter-header-block { display:flex; flex-direction:column; align-items:center; padding-bottom:14px; border-bottom:2px solid #1a3a6e; margin-bottom:6px; text-align:center; }
    .letter-header-block img { width:80px; height:80px; object-fit:contain; margin-bottom:8px; }
    .logo-placeholder { width:80px; height:80px; background:#1a3a6e; border-radius:50%; display:flex; align-items:center; justify-content:center; color:white; font-weight:700; font-size:20px; margin-bottom:8px; }
    .uni-name { font-size:16pt; font-weight:700; color:#1a3a6e; }
    .uni-sub { font-size:10pt; color:#555; margin-top:4px; }
    .header-underline { border:none; border-top:1px solid #1a3a6e; margin-bottom:20px; }
    .ref-row { display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:22px; }
    .ref-left .doc-title { font-size:14pt; font-weight:700; color:#1a3a6e; margin-bottom:4px; }
    .ref-left .doc-sub { font-size:10pt; color:#555; }
    .ref-right { text-align:right; }
    .po-number { font-size:16pt; font-weight:700; color:#1a3a6e; }
    .po-date { font-size:10pt; color:#555; margin-top:4px; }
    .info-box { border:1px solid #b0b8cc; border-radius:4px; margin-bottom:22px; overflow:hidden; }
    .info-box-title { background:#1a3a6e; color:white; font-size:10pt; font-weight:700; letter-spacing:0.8px; text-transform:uppercase; padding:6px 12px; }
    .info-grid { display:grid; grid-template-columns:220px 1fr; }
    .ig-label { padding:7px 12px; font-weight:700; font-size:11pt; border-bottom:1px solid #dde; background:#f3f5f9; color:#1a3a6e; }
    .ig-value { padding:7px 12px; font-size:11pt; border-bottom:1px solid #dde; border-left:1px solid #dde; }
    .data-table { width:100%; border-collapse:collapse; font-size:11pt; }
    .data-table th { background:#1a3a6e; color:white; padding:8px 10px; text-align:left; font-weight:700; font-size:10pt; }
    .data-table td { padding:7px 10px; border-bottom:1px solid #dde; }
    .data-table tbody tr:nth-child(even) td { background:#f5f7fb; }
    .total-row td { background:#e8edf5 !important; font-weight:700; border-top:2px solid #1a3a6e; }
    .sig-block { margin-top:48px; }
    .sig-row { display:flex; justify-content:space-between; gap:40px; margin-top:10px; }
    .sig-col { flex:1; }
    .sig-line { border-bottom:1.5px solid #333; width:240px; height:50px; margin-bottom:6px; }
    .sig-title { font-size:10pt; color:#333; }
    .sig-subtitle { font-size:10pt; color:#444; }
    .footer { margin-top:40px; border-top:1px solid #dde; padding-top:12px; display:flex; justify-content:space-between; font-size:10pt; color:#94a3b8; }
    @media print { body { background:white; padding:0; } .page { box-shadow:none; } }
  </style>
</head>
<body>${allPoHtml}</body>
</html>`;

  res.setHeader("Content-Type", "text/html");
  res.setHeader("Content-Disposition", `attachment; filename="purchase-orders-${Date.now()}.html"`);
  res.send(html);
}),
getCommitteeApprovedJobDetail: asyncHandler(async (req, res) => {
  const result = await committeeReportService.getCommitteeApprovedJobDetail(
    req.user,
    Number(req.params.jobId)
  );
  res.json({ data: result });
}),
};