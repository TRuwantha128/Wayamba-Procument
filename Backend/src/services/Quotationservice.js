import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import ExcelJS from "exceljs";
import { quotationRepository } from "../repositories/quotationRepository.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const quotationService = {
  async getSchedule(jobId) {
    const data = await quotationRepository.getJobWithSuppliers(jobId);
    if (!data) throw { status: 404, message: "Job not found" };

    const itemPrices = await quotationRepository.getItemPricesForJob(jobId);

    const suppliersWithDocs = await Promise.all(
      (data.suppliers || []).map(async (s) => {
        const docs = await quotationRepository.getDocumentsByJobAndSupplier(jobId, s.id);
        const supplierItemPrices = itemPrices.filter((p) => Number(p.supplier_id) === Number(s.id));
        return { ...s, documents: docs, item_prices: supplierItemPrices };
      })
    );

    return { ...data, suppliers: suppliersWithDocs };
  },

  async saveQuotationEntry(jobId, supplierId, data, files) {
    const { quotationReceived, quotedPrice, submissionDate, evaluationResult, itemPrices } = data;

    let computedTotal = null;
    if (itemPrices && itemPrices.length > 0) {
      let total = 0;
      for (const ip of itemPrices) {
       const row = await quotationRepository.upsertItemPrice(
          jobId,
          supplierId,
          ip.purchaseRequestId,  // this is request_items.purchase_request_id
          ip.unitPrice,
          ip.quantity
        );
        if (row?.total_price) total += parseFloat(row.total_price);
      }
      computedTotal = total > 0 ? total : null;
    }

    const finalPrice = computedTotal !== null ? computedTotal : (quotedPrice || null);

    const updated = await quotationRepository.upsertSupplierQuotation(jobId, supplierId, {
      quotationReceived,
      quotedPrice: finalPrice,
      submissionDate,
      evaluationResult,
    });
    if (!updated) throw { status: 404, message: "Supplier not linked to this job" };

    if (files && files.length > 0) {
      for (const file of files) {
        await quotationRepository.saveQuotationDocument(
          jobId, supplierId, file.path, file.mimetype, file.originalname
        );
      }
    }

    const docs = await quotationRepository.getDocumentsByJobAndSupplier(jobId, supplierId);
    const allItemPrices = await quotationRepository.getItemPricesForJob(jobId);
    const supplierItemPrices = allItemPrices.filter((p) => Number(p.supplier_id) === Number(supplierId));

    return {
      quotation_received: updated.quotation_received,
      quoted_price: updated.quoted_price,
      submission_date: updated.submission_date,
      evaluation_result: updated.evaluation_result,
      documents: docs,
      item_prices: supplierItemPrices,
    };
  },

  async addWinner(jobId, supplierId, clerkId) {
    const schedule = await quotationRepository.getJobWithSuppliers(jobId);
    if (!schedule) throw { status: 404, message: "Job not found" };
    const linked = (schedule.suppliers || []).find((s) => Number(s.id) === Number(supplierId));
    if (!linked) throw { status: 400, message: "Supplier not linked to this job" };
    return quotationRepository.addWinner(jobId, supplierId, clerkId);
  },

  async removeWinner(jobId, supplierId) {
    return quotationRepository.removeWinner(jobId, supplierId);
  },

  async serveDocument(docId, res) {
    const doc = await quotationRepository.getDocumentById(docId);
    if (!doc) throw { status: 404, message: "Document not found" };
    if (!fs.existsSync(doc.file_path)) throw { status: 404, message: "File not found on disk" };
    res.sendFile(path.resolve(doc.file_path));
  },

  async generateExcel(jobId) {
    const data = await quotationRepository.getJobWithSuppliers(jobId);
    if (!data) throw new Error("Job not found");

    const itemPrices = await quotationRepository.getItemPricesForJob(jobId);
    const suppliers = await Promise.all(
      (data.suppliers || []).map(async (s) => {
        const sip = itemPrices.filter((p) => Number(p.supplier_id) === Number(s.id));
        return { ...s, item_prices: sip };
      })
    );

    const items = data.items || [];
    const winnerIds = (data.winner_supplier_ids || []).map(Number);

    const supplierColors = [
      { header: "FF1F3864", data: "FFD6E4F0" },
      { header: "FF833C00", data: "FFFFE0CC" },
      { header: "FF375623", data: "FFD9EAD3" },
      { header: "FF4A235A", data: "FFEAD1DC" },
      { header: "FF7B3F00", data: "FFFFF2CC" },
      { header: "FF0B5345", data: "FFD0ECE8" },
      { header: "FF6E2C00", data: "FFFDEBD0" },
      { header: "FF1A237E", data: "FFE8EAF6" },
    ];

    const winnerFill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFC6EFCE" } };
    const border = { top: { style: "thin" }, left: { style: "thin" }, bottom: { style: "thin" }, right: { style: "thin" } };

    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Procurement Schedule");

    const totalCols = 4 + suppliers.length * 2 + 1;
    sheet.addRow([data.job_number + " — Procurement Schedule"]);
    sheet.mergeCells(1, 1, 1, totalCols);
    const titleCell = sheet.getRow(1).getCell(1);
    titleCell.font = { bold: true, size: 14, name: "Arial", color: { argb: "FF1F3864" } };
    titleCell.alignment = { horizontal: "center", vertical: "middle" };
    titleCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFD6E4F0" } };
    sheet.getRow(1).height = 36;

    const subNames = items.map((i) => i.item_name).join(", ");
    sheet.addRow([subNames]);
    sheet.mergeCells(2, 1, 2, totalCols);
    const subCell = sheet.getRow(2).getCell(1);
    subCell.font = { italic: true, size: 11, name: "Arial", color: { argb: "FF444444" } };
    subCell.alignment = { horizontal: "center", vertical: "middle" };
    sheet.getRow(2).height = 22;

    sheet.addRow([]);

    const headerValues = ["Job Number", "Item", "Description", "Qty"];
    for (const s of suppliers) {
      headerValues.push(s.name + "\nUnit Price (Rs.)");

      headerValues.push(s.name + "\nTotal (Rs.)");
    }
    headerValues.push("Remarks");

    const hRow = sheet.addRow(headerValues);
    hRow.height = 36;

    [1, 2, 3, 4].forEach((c) => {
      const cell = hRow.getCell(c);
      cell.font = { bold: true, color: { argb: "FFFFFFFF" }, name: "Arial", size: 10 };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF2C3E50" } };
      cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
      cell.border = border;
    });

    suppliers.forEach((s, i) => {
      const color = supplierColors[i % supplierColors.length];
      const col1 = 5 + i * 2;
      const col2 = col1 + 1;
      [col1, col2].forEach((c) => {
        const cell = hRow.getCell(c);
        cell.font = { bold: true, color: { argb: "FFFFFFFF" }, name: "Arial", size: 10 };
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: color.header } };
        cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
        cell.border = border;
      });
    });

    const remarksCell = hRow.getCell(5 + suppliers.length * 2);
    remarksCell.font = { bold: true, color: { argb: "FFFFFFFF" }, name: "Arial", size: 10 };
    remarksCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF2C3E50" } };
    remarksCell.alignment = { horizontal: "center", vertical: "middle" };
    remarksCell.border = border;

    for (let idx = 0; idx < items.length; idx++) {
      const item = items[idx];
      const dRow = sheet.addRow([]);
      dRow.height = 20;

      dRow.getCell(1).value = idx === 0 ? data.job_number : "";
      dRow.getCell(2).value = item.item_name || "";
      dRow.getCell(3).value = item.item_description || "";
      dRow.getCell(4).value = item.quantity || 1;

      [1, 2, 3, 4].forEach((c) => {
        const cell = dRow.getCell(c);
        cell.font = { name: "Arial", size: 10 };
        cell.border = border;
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF5F5F5" } };
      });

      suppliers.forEach((s, i) => {
        const isWinner = winnerIds.includes(Number(s.id));
        const color = supplierColors[i % supplierColors.length];

        // ✅ Fixed: match by purchase_request_id which is stored in supplier_item_prices
        const ip = (s.item_prices || []).find(
          (p) => Number(p.purchase_request_id) === Number(item.purchase_request_id)
        );

        const unitPrice = ip ? parseFloat(ip.unit_price || 0) : "";
        const totalPrice = ip ? parseFloat(ip.total_price || 0) : "";
        const col1 = 5 + i * 2;
        const col2 = col1 + 1;

        [col1, col2].forEach((c, j) => {
          const cell = dRow.getCell(c);
          cell.value = j === 0 ? unitPrice : totalPrice;
          cell.font = { name: "Arial", size: 10, bold: isWinner };
          cell.alignment = { horizontal: "center", vertical: "middle" };
          cell.border = border;
          cell.fill = isWinner
            ? winnerFill
            : { type: "pattern", pattern: "solid", fgColor: { argb: color.data } };
        });
      });

      dRow.getCell(5 + suppliers.length * 2).border = border;
    }

    const supplierTotals = {};
    for (const s of suppliers) {
      const fromItems = (s.item_prices || []).reduce((sum, ip) => sum + parseFloat(ip.total_price || 0), 0);
      supplierTotals[s.id] = fromItems > 0 ? fromItems : parseFloat(s.quoted_price || 0);
    }

    const totRow = sheet.addRow([]);
    totRow.height = 22;
    totRow.getCell(1).value = "TOTAL";
    [1, 2, 3, 4].forEach((c) => {
      const cell = totRow.getCell(c);
      cell.font = { bold: true, name: "Arial", size: 10 };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE0E0E0" } };
      cell.border = border;
    });
    totRow.getCell(1).alignment = { horizontal: "right" };

    suppliers.forEach((s, i) => {
      const isWinner = winnerIds.includes(Number(s.id));
      const color = supplierColors[i % supplierColors.length];
      const total = supplierTotals[s.id] || 0;
      const col1 = 5 + i * 2;
      const col2 = col1 + 1;
      totRow.getCell(col1).border = border;
      totRow.getCell(col1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: color.data } };
      const cellTot = totRow.getCell(col2);
      cellTot.value = total || "";
      cellTot.font = { bold: true, name: "Arial", size: 10 };
      cellTot.border = border;
      cellTot.alignment = { horizontal: "center", vertical: "middle" };
      cellTot.fill = isWinner
        ? winnerFill
        : { type: "pattern", pattern: "solid", fgColor: { argb: color.data } };
    });
    totRow.getCell(5 + suppliers.length * 2).border = border;

    const detailStyles = [
      { label: "Quotation Received?", key: "quotation_received", format: (v) => (v ? "Yes" : "No"), bg: "FFE8F5E9" },
      { label: "Submission Date", key: "submission_date", format: (v) => v ? new Date(v).toLocaleDateString("en-GB") : "", bg: "FFFCE4EC" },
      { label: "Evaluation Notes", key: "evaluation_result", format: (v) => v || "", bg: "FFFFF8E1" },
    ];

    for (const field of detailStyles) {
      const dRow = sheet.addRow([]);
      dRow.height = 18;
      dRow.getCell(1).value = field.label;
      dRow.getCell(1).font = { bold: true, italic: true, name: "Arial", size: 9 };
      dRow.getCell(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: field.bg } };
      dRow.getCell(1).border = border;

      [2, 3, 4].forEach((c) => {
        dRow.getCell(c).fill = { type: "pattern", pattern: "solid", fgColor: { argb: field.bg } };
        dRow.getCell(c).border = border;
      });

      suppliers.forEach((s, i) => {
        const color = supplierColors[i % supplierColors.length];
        const col1 = 5 + i * 2;
        const col2 = col1 + 1;
        const val = field.format(s[field.key]);
        const cell = dRow.getCell(col1);
        cell.value = val;
        cell.font = { name: "Arial", size: 9 };
        cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: color.data } };
        cell.border = border;
        dRow.getCell(col2).fill = { type: "pattern", pattern: "solid", fgColor: { argb: color.data } };
        dRow.getCell(col2).border = border;
      });
      dRow.getCell(5 + suppliers.length * 2).border = border;
    }

    if (winnerIds.length > 0) {
      sheet.addRow([]);
      for (const s of suppliers.filter((s) => winnerIds.includes(Number(s.id)))) {
        const wRow = sheet.addRow([
          "✓ SELECTED SUPPLIER",
          s.name,
          s.quoted_price ? "Rs. " + parseFloat(s.quoted_price).toFixed(2) : "",
        ]);
        wRow.eachCell((cell) => {
          cell.font = { bold: true, name: "Arial", size: 11, color: { argb: "FF375623" } };
          cell.fill = winnerFill;
        });
        wRow.height = 20;
      }
    }

    sheet.getColumn(1).width = 16;
    sheet.getColumn(2).width = 18;
    sheet.getColumn(3).width = 24;
    sheet.getColumn(4).width = 6;
    for (let i = 0; i < suppliers.length; i++) {
      sheet.getColumn(5 + i * 2).width = 20;
      sheet.getColumn(6 + i * 2).width = 16;
    }
    sheet.getColumn(5 + suppliers.length * 2).width = 18;

    const fname = "ps_" + jobId + "_" + Date.now() + ".xlsx";
    const uploadsDir = path.join(__dirname, "../../uploads");
    if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });
    const outputPath = path.join(uploadsDir, fname);
    await workbook.xlsx.writeFile(outputPath);
    return outputPath;
  },

  async getSupplierDocuments(jobId, supplierId) {
    return quotationRepository.getDocumentsByJobAndSupplier(jobId, supplierId);
  },
};