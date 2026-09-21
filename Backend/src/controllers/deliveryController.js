import { deliveryService } from "../services/deliveryService.js";
import { deliveryRepository } from "../repositories/deliveryRepository.js";
import { buildVoucherWorkbook, voucherCells } from "../utils/voucherExcel.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { fileURLToPath } from "url";
import path from "path";
import fs from "fs";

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

const fmtDate = (v) =>
  v
    ? new Date(v).toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "long",
        year: "numeric",
      })
    : "—";

const buildDeliveryNoteHtml = (note) => {
  const logoBase64 = getLogoBase64();

  const qtys = note.quantitiesDelivered || [];
  const detailed = qtys.some((q) => q.quantityAccepted !== undefined);
  const anyRejected = qtys.some((q) => Number(q.quantityRejected || 0) > 0);
  const itemRows = qtys
    .map(
      (q) => `
    <tr>
      <td>${q.itemName}${q.rejectReason ? `<div style="font-size:9.5pt;color:#b91c1c">Rejected: ${q.rejectReason}</div>` : ""}</td>
      <td style="text-align:center">${q.quantityOrdered}</td>
      <td style="text-align:center">${q.quantityDelivered}</td>${detailed ? `
      <td style="text-align:center">${q.quantityAccepted}</td>
      <td style="text-align:center">${q.quantityRejected || 0}</td>` : ""}
    </tr>`
    )
    .join("");

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8"/>
  <title>Delivery Note — ${note.noteNumber}</title>
  <style>
  * { margin:0; padding:0; box-sizing:border-box; }
  body { font-family:'Times New Roman',Times,serif; color:#111; background:#f0f2f5; padding:40px 24px; font-size:13pt; line-height:1.7; }
  .page { background:white; max-width:860px; margin:0 auto; padding:48px 56px; box-shadow:0 4px 32px rgba(0,0,0,0.15); border-radius:4px; }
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
  .note-number { font-size:16pt; font-weight:700; color:#1a3a6e; }
  .note-date { font-size:10pt; color:#555; margin-top:4px; }
  .info-box { border:1px solid #b0b8cc; border-radius:4px; margin-bottom:22px; overflow:hidden; }
  .info-box-title { background:#1a3a6e; color:white; font-size:10pt; font-weight:700; letter-spacing:0.8px; text-transform:uppercase; padding:6px 12px; }
  .info-grid { display:grid; grid-template-columns:220px 1fr; }
  .ig-label { padding:7px 12px; font-weight:700; font-size:11pt; border-bottom:1px solid #dde; background:#f3f5f9; color:#1a3a6e; }
  .ig-value { padding:7px 12px; font-size:11pt; border-bottom:1px solid #dde; border-left:1px solid #dde; }
  .data-table { width:100%; border-collapse:collapse; font-size:11pt; }
  .data-table th { background:#1a3a6e; color:white; padding:8px 10px; text-align:left; font-weight:700; font-size:10pt; }
  .data-table td { padding:7px 10px; border-bottom:1px solid #dde; }
  .data-table tbody tr:nth-child(even) td { background:#f5f7fb; }
  .accepted-badge { display:inline-block; padding:4px 14px; border-radius:20px; font-weight:700; font-size:10pt; background:#d1fae5; color:#065f46; border:1px solid #6ee7b7; }
  .sig-block { margin-top:48px; }
  .sig-row { display:flex; justify-content:space-between; gap:40px; margin-top:10px; }
  .sig-col { flex:1; }
  .sig-line { border-bottom:1.5px solid #333; width:240px; height:50px; margin-bottom:6px; }
  .sig-name { font-size:11pt; font-weight:700; color:#1a3a6e; }
  .sig-title { font-size:10pt; color:#333; }
  .sig-subtitle { font-size:10pt; color:#444; }
  .footer { margin-top:40px; border-top:1px solid #dde; padding-top:12px; display:flex; justify-content:space-between; font-size:10pt; color:#94a3b8; }
  @media print { body { background:white; padding:0; } .page { box-shadow:none; } }
  </style>
</head>
<body>
<div class="page">
  <div class="letter-header-block">
  ${
    logoBase64
      ? `<img src="${logoBase64}" alt="Wayamba University" />`
      : `<div class="logo-placeholder">WU</div>`
  }
  <div>
    <div class="uni-name">WAYAMBA UNIVERSITY OF SRI LANKA</div>
    <div class="uni-sub">Procurement Department — Supply Branch</div>
  </div>
  </div>
  <hr class="header-underline" />

  <div class="ref-row">
  <div class="ref-left">
    <div class="doc-title">DELIVERY NOTE / GOODS RECEIVED NOTE</div>
    <div class="doc-sub">Official Procurement Document</div>
  </div>
  <div class="ref-right">
    <div class="note-number">${note.noteNumber}</div>
    <div class="note-date">Date: ${fmtDate(note.deliveryDate)}</div>
  </div>
  </div>

  <div class="info-box">
  <div class="info-box-title">1. Document Information</div>
  <div class="info-grid">
    <div class="ig-label">Delivery Note No.</div>
    <div class="ig-value">${note.noteNumber}</div>
    <div class="ig-label">Purchase Order No.</div>
    <div class="ig-value">${note.poNumber}</div>
    <div class="ig-label">Job Number</div>
    <div class="ig-value">${note.jobNumber}</div>
    <div class="ig-label">Supplier Name</div>
    <div class="ig-value"><strong>${note.supplierName}</strong></div>
    <div class="ig-label">Department</div>
    <div class="ig-value">${note.department}</div>
    <div class="ig-label">Requesting Office</div>
    <div class="ig-value">${note.requestingOffice}</div>
    <div class="ig-label">Delivery Date</div>
    <div class="ig-value">${fmtDate(note.deliveryDate)}</div>
    <div class="ig-label">Confirmed By</div>
    <div class="ig-value">${note.confirmedBy}</div>
    <div class="ig-label">Remarks</div>
    <div class="ig-value">${note.remarks || "—"}</div>
  </div>
  </div>

  <div class="info-box">
  <div class="info-box-title">2. Item Details</div>
  <table class="data-table">
    <thead>
      <tr>
        <th>Item Description</th>
        <th style="text-align:center">Qty Ordered</th>
        <th style="text-align:center">Qty Delivered</th>${detailed ? `
        <th style="text-align:center">Accepted</th>
        <th style="text-align:center">Rejected</th>` : ""}
      </tr>
    </thead>
    <tbody>${itemRows || `<tr><td colspan="${detailed ? 5 : 3}" style="color:#94a3b8;padding:12px">No items</td></tr>`}</tbody>
  </table>
  </div>

  <div style="margin-top:1.5rem; text-align:center;">
  <span class="accepted-badge"${anyRejected ? ' style="background:#fef3c7;color:#92400e;border-color:#fcd34d"' : ""}>${anyRejected ? "✓ Accepted with rejections" : "✓ Delivery Accepted"}</span>
  </div>

  <p style="margin-top:1.5rem; font-size:11pt; font-style:italic; color:#333; line-height:1.6">
  This Delivery Note / Goods Received Note confirms that the above items have been
  delivered and accepted by the requesting unit of Wayamba University of Sri Lanka
  in accordance with the procurement procedures.
  </p>

  <div class="sig-block">
  <div class="sig-row">
    <div class="sig-col">
      <div class="sig-line"></div>
      <div class="sig-name">${note.confirmedBy}</div>
      <div class="sig-title">Confirmed by</div>
      <div class="sig-subtitle">Requesting Official</div>
    </div>
    <div class="sig-col">
      <div class="sig-line"></div>
      <div class="sig-title">Received on behalf of</div>
      <div class="sig-subtitle">Supply Branch</div>
      <div class="sig-subtitle">Wayamba University of Sri Lanka</div>
    </div>
  </div>
  </div>

  <div class="footer">
  <span>Wayamba University of Sri Lanka — Procurement System</span>
  <span>${note.noteNumber} — Generated ${fmtDate(note.generatedAt)}</span>
  </div>
</div>
</body>
</html>`;

  return html;
};

export const deliveryController = {
  sendDeliveryLink: asyncHandler(async (req, res) => {
    const result = await deliveryService.sendDeliveryLink(
      req.user,
      Number(req.params.poId),
      req.body?.requesterId ? Number(req.body.requesterId) : null
    );
    res.status(201).json({ data: result, message: "Delivery link sent successfully" });
  }),

  getConfirmationByToken: asyncHandler(async (req, res) => {
    // ?rid= is the requester_id passed in the notification link
    // It filters the items shown to only that requester's PR items
    const requesterId = req.query.rid ? Number(req.query.rid) : null;
    const result = await deliveryService.getDeliveryConfirmationByToken(
      req.params.token,
      requesterId
    );
    res.json({ data: result });
  }),

  submitConfirmation: asyncHandler(async (req, res) => {
    const result = await deliveryService.submitDeliveryConfirmation(
      req.params.token,
      req.body
    );
    res.json({ data: result, message: "Delivery confirmed successfully" });
  }),

  getPOsWithDeliveryStatus: asyncHandler(async (req, res) => {
    const result = await deliveryService.getPOsWithDeliveryStatus(
      req.user,
      Number(req.params.jobId)
    );
    res.json({ data: result });
  }),

  downloadDeliveryNote: asyncHandler(async (req, res) => {
    const note = await deliveryService.getDeliveryNoteByPo(
      req.user,
      Number(req.params.poId)
    );

    const html = buildDeliveryNoteHtml(note);

    res.setHeader("Content-Type", "text/html");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="delivery-note-${note.noteNumber}.html"`
    );
    res.send(html);
    
  }),
  getPaymentVouchersByJob: asyncHandler(async (req, res) => {
    const result = await deliveryService.getPaymentVouchersByJob(
      req.user,
      Number(req.params.jobId)
    );
    res.json({ data: result });
  }),

  downloadPaymentVoucher: asyncHandler(async (req, res) => {
    const voucher = req.params.voucherId
      ? await deliveryService.getPaymentVoucherById(req.user, Number(req.params.voucherId))
      : await deliveryService.getPaymentVoucherByPo(req.user, Number(req.params.poId));

    if (voucher.voucher_type) {
      const buffer = await buildVoucherWorkbook(voucher.voucher_type, voucherCells(voucher));
      const name = `Voucher-${voucher.voucher_type}-${voucher.voucher_no}-${voucher.financial_year}.xlsx`.replace(/[^\w.-]+/g, "_");
      res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      res.setHeader("Content-Disposition", `attachment; filename="${name}"`);
      res.setHeader("Access-Control-Expose-Headers", "Content-Disposition");
      return res.send(buffer);
    }

    const logoBase64 = getLogoBase64();

    const fmtCurrency = (v) =>
      v != null
        ? `LKR ${Number(v).toLocaleString("en-LK", { minimumFractionDigits: 2 })}`
        : "—";

    const voucherLines = Array.isArray(voucher.line_items)
      ? voucher.line_items
      : (() => { try { return JSON.parse(voucher.line_items || "[]"); } catch { return []; } })();
    const lineItemsTable = voucherLines.length
      ? `<div class="info-box">
    <div class="info-box-title">3. Items Received</div>
    <table style="width:100%;border-collapse:collapse;font-size:11pt">
      <thead><tr style="background:#1a3a6e;color:white">
        <th style="padding:8px 10px;text-align:left">Item</th>
        <th style="padding:8px 10px;text-align:center">Qty</th>
        <th style="padding:8px 10px;text-align:right">Rate</th>
        <th style="padding:8px 10px;text-align:center">VAT</th>
        <th style="padding:8px 10px;text-align:right">Amount</th>
      </tr></thead>
      <tbody>${voucherLines.map((l) => `<tr>
        <td style="padding:7px 10px;border-bottom:1px solid #dde">${l.itemName}</td>
        <td style="padding:7px 10px;border-bottom:1px solid #dde;text-align:center">${l.quantity}</td>
        <td style="padding:7px 10px;border-bottom:1px solid #dde;text-align:right">${fmtCurrency(l.rate)}</td>
        <td style="padding:7px 10px;border-bottom:1px solid #dde;text-align:center">${l.vatPercentage}%</td>
        <td style="padding:7px 10px;border-bottom:1px solid #dde;text-align:right">${fmtCurrency(l.amount)}</td>
      </tr>`).join("")}</tbody>
    </table>
  </div>`
      : "";

    const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8"/>
  <title>Payment Voucher — ${voucher.voucher_number}</title>
  <style>
    * { margin:0; padding:0; box-sizing:border-box; }
    body { font-family:'Times New Roman',Times,serif; color:#111; background:#f0f2f5; padding:40px 24px; font-size:13pt; line-height:1.7; }
    .page { background:white; max-width:860px; margin:0 auto; padding:48px 56px; box-shadow:0 4px 32px rgba(0,0,0,0.15); border-radius:4px; }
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
    .voucher-number { font-size:16pt; font-weight:700; color:#1a3a6e; }
    .voucher-date { font-size:10pt; color:#555; margin-top:4px; }
    .info-box { border:1px solid #b0b8cc; border-radius:4px; margin-bottom:22px; overflow:hidden; }
    .info-box-title { background:#1a3a6e; color:white; font-size:10pt; font-weight:700; letter-spacing:0.8px; text-transform:uppercase; padding:6px 12px; }
    .info-grid { display:grid; grid-template-columns:220px 1fr; }
    .ig-label { padding:7px 12px; font-weight:700; font-size:11pt; border-bottom:1px solid #dde; background:#f3f5f9; color:#1a3a6e; }
    .ig-value { padding:7px 12px; font-size:11pt; border-bottom:1px solid #dde; border-left:1px solid #dde; }
    .amount-box { background:#f0f9ff; border:2px solid #1a3a6e; border-radius:4px; padding:16px 20px; margin-bottom:22px; display:flex; justify-content:space-between; align-items:center; }
    .amount-label { font-size:12pt; font-weight:700; color:#1a3a6e; }
    .amount-value { font-size:18pt; font-weight:700; color:#1a3a6e; }
    .sig-block { margin-top:48px; }
    .sig-row { display:flex; justify-content:space-between; gap:40px; margin-top:10px; }
    .sig-col { flex:1; }
    .sig-line { border-bottom:1.5px solid #333; width:200px; height:50px; margin-bottom:6px; }
    .sig-name { font-size:11pt; font-weight:700; color:#1a3a6e; }
    .sig-title { font-size:10pt; color:#333; }
    .footer { margin-top:40px; border-top:1px solid #dde; padding-top:12px; display:flex; justify-content:space-between; font-size:10pt; color:#94a3b8; }
    @media print { body { background:white; padding:0; } .page { box-shadow:none; } }
  </style>
</head>
<body>
<div class="page">
  <div class="letter-header-block">
    ${logoBase64 ? `<img src="${logoBase64}" alt="Wayamba University" />` : `<div class="logo-placeholder">WU</div>`}
    <div>
      <div class="uni-name">WAYAMBA UNIVERSITY OF SRI LANKA</div>
      <div class="uni-sub">Procurement Department — Supply Branch</div>
    </div>
  </div>
  <hr class="header-underline" />

  <div class="ref-row">
    <div class="ref-left">
      <div class="doc-title">PAYMENT VOUCHER</div>
      <div class="doc-sub">Official Procurement Document</div>
    </div>
    <div class="ref-right">
      <div class="voucher-number">${voucher.voucher_number}</div>
      <div class="voucher-date">Date: ${fmtDate(voucher.voucher_date)}</div>
    </div>
  </div>

  <div class="info-box">
    <div class="info-box-title">1. Voucher Information</div>
    <div class="info-grid">
      <div class="ig-label">Voucher Number</div>
      <div class="ig-value">${voucher.voucher_number}</div>
      <div class="ig-label">Job Number</div>
      <div class="ig-value">${voucher.job_number}</div>
      <div class="ig-label">Purchase Order No.</div>
      <div class="ig-value">${voucher.po_number}</div>
      <div class="ig-label">Delivery Note Ref.</div>
      <div class="ig-value">${voucher.delivery_note_reference}</div>
      <div class="ig-label">Invoice Reference</div>
      <div class="ig-value">${voucher.invoice_reference || "—"}</div>
      <div class="ig-label">Voucher Date</div>
      <div class="ig-value">${fmtDate(voucher.voucher_date)}</div>
    </div>
  </div>

  <div class="info-box">
    <div class="info-box-title">2. Supplier Information</div>
    <div class="info-grid">
      <div class="ig-label">Supplier Name</div>
      <div class="ig-value"><strong>${voucher.supplier_name}</strong></div>
      <div class="ig-label">Supplier Code</div>
      <div class="ig-value">${voucher.supplier_code || "—"}</div>
      <div class="ig-label">Department</div>
      <div class="ig-value">${voucher.department}</div>
    </div>
  </div>

  ${lineItemsTable}

  <div class="amount-box">
    <div class="amount-label">${voucher.is_partial ? "Part Payment — Amount Payable" : "Total Payable Amount"}</div>
    <div class="amount-value">${fmtCurrency(voucher.payable_amount)}</div>
  </div>

  <p style="font-size:11pt; font-style:italic; color:#333; line-height:1.6; margin-bottom:1.5rem;">
    This Payment Voucher authorises payment to the above supplier in accordance with
    the procurement procedures of Wayamba University of Sri Lanka.
    Payment is subject to verification of the referenced Delivery Note and Purchase Order.
  </p>

  <div class="sig-block">
    <div class="sig-row">
      <div class="sig-col">
        <div class="sig-line"></div>
        <div class="sig-title">Prepared by</div>
        <div class="sig-subtitle">Subject Clerk / Supply Branch</div>
      </div>
      <div class="sig-col">
        <div class="sig-line"></div>
        <div class="sig-title">Verified by</div>
        <div class="sig-subtitle">Finance Officer</div>
      </div>
      <div class="sig-col">
        <div class="sig-line"></div>
        <div class="sig-title">Approved by</div>
        <div class="sig-subtitle">Director / Bursar</div>
      </div>
    </div>
  </div>

  <div class="footer">
    <span>Wayamba University of Sri Lanka — Procurement System</span>
    <span>${voucher.voucher_number} — Generated ${fmtDate(voucher.created_at)}</span>
  </div>
</div>
</body>
</html>`;

    res.setHeader("Content-Type", "text/html");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="payment-voucher-${voucher.voucher_number}.html"`
    );
    res.send(html);
  }),

  downloadDeliveryNoteById: asyncHandler(async (req, res) => {
    const note = await deliveryService.getDeliveryNoteById(req.user, Number(req.params.noteId));
    const html = buildDeliveryNoteHtml(note);
    res.setHeader("Content-Type", "text/html");
    res.setHeader("Content-Disposition", `attachment; filename="delivery-note-${note.noteNumber}.html"`);
    res.send(html);
  }),

  getMyDeliveries: asyncHandler(async (req, res) => {
    const result = await deliveryService.getMyDeliveries(req.user);
    res.json({ data: result });
  }),

  countMyOpenDeliveries: asyncHandler(async (req, res) => {
    const count = await deliveryService.countMyOpenDeliveries(req.user);
    res.json({ count });
  }),

  recordReceipt: asyncHandler(async (req, res) => {
    const result = await deliveryService.recordReceipt(req.user, req.params.token, req.body);
    res.status(201).json({ data: result, message: "Delivery recorded" });
  }),

  getVoucherDraft: asyncHandler(async (req, res) => {
    const result = await deliveryService.getVoucherDraft(req.user, Number(req.params.poId));
    res.json({ data: result });
  }),

  nextVoucherNumber: asyncHandler(async (req, res) => {
    const result = await deliveryService.nextVoucherNumber(req.user, String(req.query.type || "").toUpperCase(), req.query.year);
    res.json({ data: result });
  }),

  createVoucher: asyncHandler(async (req, res) => {
    const result = await deliveryService.createVoucher(req.user, Number(req.params.poId), req.body);
    res.status(201).json({ data: result, message: "Payment voucher created" });
  }),

  listObjectCodes: asyncHandler(async (req, res) => {
    const result = await deliveryService.listObjectCodes(req.user);
    res.json({ data: result });
  }),

  addObjectCode: asyncHandler(async (req, res) => {
    const result = await deliveryService.addObjectCode(req.user, req.body);
    res.status(201).json({ data: result });
  }),

  removeObjectCode: asyncHandler(async (req, res) => {
    const result = await deliveryService.removeObjectCode(req.user, Number(req.params.id));
    res.json({ data: result });
  }),

  closeOrder: asyncHandler(async (req, res) => {
    const result = await deliveryService.shortCloseOrder(req.user, Number(req.params.poId), req.body?.reason);
    res.json({ data: result, message: "Order closed" });
  }),
};
