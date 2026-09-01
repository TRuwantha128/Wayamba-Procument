import path from "path";
  import fs from "fs";
  import { fileURLToPath } from "url";
  import ExcelJS from "exceljs";
  import { quotationRepository } from "../repositories/Quotationrepository.js";

  const __dirname = path.dirname(fileURLToPath(import.meta.url));

  // Threshold that decides Major vs Minor Committee, based on the
  // original request's estimated cost (NOT the quoted/negotiated total).
  const MAJOR_COMMITTEE_THRESHOLD = 10_000_000;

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

      // Total is unit_price * quantity ONLY. VAT % / VAT Received are stored for
      // future use but never factored into the total right now.
      let computedTotal = null;
      if (itemPrices && itemPrices.length > 0) {
        let total = 0;
        for (const ip of itemPrices) {
        const row = await quotationRepository.upsertItemPrice(
            jobId,
            supplierId,
            ip.purchaseRequestId,  // this is request_items.purchase_request_id
            ip.unitPrice,
            ip.quantity,
            ip.vatPercentage,
            ip.vatReceived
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

    // ─────────────────────────────────────────────────────────────
    // Excel export — matches the OFFICIAL government "Price Schedule"
    // form exactly (Minor/Major Committee no., File No. box, Quotation
    // No., Quoted/Not Quoted lists, per-supplier price + VAT + trade
    // name line, VAT REGISTERED/VAT CLAIM row, Prepared/Checked by,
    // Special Reasons / Note boxes). No extra rows are added beyond
    // what the paper form has.
    // ─────────────────────────────────────────────────────────────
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

      // ── Split suppliers into Quoted / Late / Not Quoted using the
      // actual submission deadline sent to each supplier (quotation_requests) ──
      const deadlines = await quotationRepository.getSubmissionDeadlines(jobId);
      const deadlineMap = {};
      deadlines.forEach((d) => {
        deadlineMap[Number(d.supplier_id)] = d.submission_deadline;
      });

      const isLate = (s) => {
        if (!s.quotation_received || !s.submission_date) return false;
        const deadline = deadlineMap[Number(s.id)];
        if (!deadline) return false;
        return new Date(s.submission_date) > new Date(deadline);
      };

      const quoted = suppliers.filter((s) => s.quotation_received && !isLate(s));
      const lateQuoted = suppliers.filter((s) => s.quotation_received && isLate(s));
      const notQuoted = suppliers.filter((s) => !s.quotation_received);

      // ── Major / Minor Committee, based on the request's estimated cost ──
      const estimatedCost = parseFloat(data.estimated_cost || 0);
      const committeeType = estimatedCost > MAJOR_COMMITTEE_THRESHOLD ? "Major" : "Minor";

      // ── Quotation No. / Committee No. / File No., derived from job_number ──
      // job_number format: "{year}/WU/{method}/{serial}" e.g. "2026/WU/SQ/048"
      const jobNumber = data.job_number || "";
      const jnParts = jobNumber.split("/"); // [year, WU, method, serial]
      const year = jnParts[0] || "";
      const serial = jnParts[3] || "";
      const quotationNo = year && serial ? `${year}/${serial}` : jobNumber;
      const committeeLabel = `${committeeType} Committee:-${jobNumber}`;
      const fileNoLabel = `File No:-${jobNumber}`;

      const border = { top: { style: "thin" }, left: { style: "thin" }, bottom: { style: "thin" }, right: { style: "thin" } };
      const headerFill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFD9D9D9" } };

      const workbook = new ExcelJS.Workbook();
      const sheet = workbook.addWorksheet("Price Schedule");

      // ── A4 print setup: portrait, fit to 1 page wide x 1 page tall,
      // margins matching the official paper form ──
      sheet.pageSetup = {
        paperSize: 9, // A4
        orientation: "portrait",
        fitToPage: true,
        fitToWidth: 1,
        fitToHeight: 1,
        horizontalCentered: true,
        margins: { left: 0.7, right: 0.7, top: 0.75, bottom: 0.75, header: 0.3, footer: 0.3 },
      };

      const baseCols = 3; // Item no, Qty, Item & Specification called for
      const totalCols = baseCols + suppliers.length;
      const FONT = "Times New Roman";

      // Helper to convert a column number to its Excel letter (1 -> A, 27 -> AA, etc.)
      const colLetter = (n) => {
        let s = "";
        while (n > 0) {
          const rem = (n - 1) % 26;
          s = String.fromCharCode(65 + rem) + s;
          n = Math.floor((n - 1) / 26);
        }
        return s;
      };

      // Helper to apply a border around every cell in a merged range
      const borderRange = (r1, c1, r2, c2) => {
        for (let rr = r1; rr <= r2; rr++) {
          for (let cc = c1; cc <= c2; cc++) {
            sheet.getCell(rr, cc).border = border;
          }
        }
      };

      let r = 1;

      // ── Row 1: Committee No. (left) + File No. box (right) ──
      sheet.getCell(r, 1).value = committeeLabel;
      sheet.getCell(r, 1).font = { name: FONT, size: 12 };

      const fileNoStartCol = Math.max(baseCols + 1, totalCols - 1);
      sheet.mergeCells(r, fileNoStartCol, r, totalCols);
      const fileNoCell = sheet.getCell(r, fileNoStartCol);
      fileNoCell.value = fileNoLabel;
      fileNoCell.font = { name: FONT, size: 12 };
      fileNoCell.alignment = { horizontal: "center", vertical: "center" };
      borderRange(r, fileNoStartCol, r, totalCols);
      r += 2;

      // ── Quotation No. ──
      sheet.getCell(r, 1).value = `Quotation No.${quotationNo}`;
      sheet.getCell(r, 1).font = { name: FONT, size: 12 };
      r += 2;

      // ── University header ──
      sheet.getCell(r, 1).value = "WAYAMBA UNIVERSITY OF SRI LANKA";
      sheet.getCell(r, 1).font = { name: FONT, size: 12 };
      r++;
      sheet.getCell(r, 1).value = "KULIYAPITIYA";
      sheet.getCell(r, 1).font = { name: FONT, size: 12 };
      r += 2;

      // ── Subject line ──
      const itemTitle = items.map((i) => i.item_name).join(", ");
      sheet.mergeCells(r, 1, r, totalCols);
      const subjCell = sheet.getCell(r, 1);
      subjCell.value = "Purchasing of " + itemTitle;
      subjCell.font = { name: FONT, size: 12, bold: true, italic: true, underline: true };
      subjCell.alignment = { horizontal: "center" };
      r += 2;

      // ── Quoted / Not Quoted lists ──
      sheet.getCell(r, 1).value = "Quotation were collected from following companies";
      sheet.getCell(r, 1).font = { name: FONT, size: 12, bold: true, underline: true };
      r += 2;

      sheet.getCell(r, 1).value = "Quoted";
      sheet.getCell(r, 1).font = { name: FONT, size: 12, bold: true, underline: true };
      r++;
      sheet.getCell(r, 1).value = quoted.length
        ? quoted.map((s, i) => `${i + 1}. ${s.name}`).join("    ")
        : "None";
      sheet.getCell(r, 1).font = { name: FONT, size: 12 };
      r += 2;

      if (lateQuoted.length > 0) {
        sheet.getCell(r, 1).value = "Late";
        sheet.getCell(r, 1).font = { name: FONT, size: 12, bold: true, underline: true };
        r++;
        sheet.getCell(r, 1).value = lateQuoted.map((s, i) => `${i + 1}. ${s.name}`).join("    ");
        sheet.getCell(r, 1).font = { name: FONT, size: 12 };
        r += 2;
      }

      sheet.getCell(r, 1).value = "Not Quoted";
      sheet.getCell(r, 1).font = { name: FONT, size: 12, bold: true, underline: true };
      r++;
      sheet.getCell(r, 1).value = notQuoted.length
        ? notQuoted.map((s, i) => `${i + 1}. ${s.name}`).join("    ")
        : "None";
      sheet.getCell(r, 1).font = { name: FONT, size: 12 };
      r += 2;

      // ── Comparison table header ──
      const headerRow = r;
      sheet.getCell(headerRow, 1).value = "Item no";
      sheet.getCell(headerRow, 2).value = "Qty";
      sheet.getCell(headerRow, 3).value = "Item & Specification called for";
      suppliers.forEach((s, i) => {
        sheet.getCell(headerRow, baseCols + 1 + i).value = `${s.name}\n(Rs.)`;
      });
      sheet.getRow(headerRow).height = 46.8;
      for (let c = 1; c <= totalCols; c++) {
        const cell = sheet.getCell(headerRow, c);
        cell.font = { name: FONT, size: 12, bold: true };
        cell.alignment = { horizontal: "center", vertical: "top", wrapText: true };
        cell.fill = headerFill;
        cell.border = border;
      }
      r++;

      // ── Item rows ──
      items.forEach((item, idx) => {
        const dataRow = r;
        sheet.getCell(dataRow, 1).value = idx + 1;
        sheet.getCell(dataRow, 2).value = item.quantity || 1;
        sheet.getCell(dataRow, 3).value = item.item_name;
        [1, 2, 3].forEach((c) => {
          const cell = sheet.getCell(dataRow, c);
          cell.font = { name: FONT, size: 12 };
          cell.alignment = { horizontal: "center", vertical: "center", wrapText: true };
          cell.border = border;
        });

        suppliers.forEach((s, i) => {
          const col = baseCols + 1 + i;
          const ip = (s.item_prices || []).find(
            (p) => Number(p.purchase_request_id) === Number(item.purchase_request_id)
          );

          // Cell shows the LINE TOTAL (unit price x quantity), not the unit price.
          let cellText = "";
          if (ip && ip.unit_price) {
            const qty = parseFloat(ip.quantity || item.quantity || 1);
            const totalPrice = parseFloat(ip.unit_price) * qty;
            const priceFmt = totalPrice.toLocaleString("en-LK", {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            });
            const priceLine = ip.vat_received ? `${priceFmt} + VAT` : priceFmt;
            const tradeLine = s.evaluation_result ? s.evaluation_result : "";
            cellText = tradeLine ? `${priceLine}\n${tradeLine}` : priceLine;
          }

          const cell = sheet.getCell(dataRow, col);
          cell.value = cellText;
          cell.font = { name: FONT, size: 12 };
          cell.alignment = { horizontal: "center", vertical: "center", wrapText: true };
          cell.border = border;
        });

        sheet.getRow(dataRow).height = 68;
        r++;
      });

      // ── VAT REGISTERED / NOT VAT REGISTERED row ──
      const vatRow = r;
      sheet.mergeCells(vatRow, 1, vatRow, baseCols);
      sheet.getCell(vatRow, 1).value = "";
      borderRange(vatRow, 1, vatRow, baseCols);
      suppliers.forEach((s, i) => {
        const col = baseCols + 1 + i;
        const vatReceivedAny = (s.item_prices || []).some((ip) => ip.vat_received);
        const cell = sheet.getCell(vatRow, col);
        cell.value = vatReceivedAny ? "VAT REGISTERED\nVAT CLAIM" : "NOT VAT REGISTERED";
        cell.font = { name: FONT, size: 12 };
        cell.alignment = { horizontal: "center", vertical: "top", wrapText: true };
        cell.fill = headerFill;
        cell.border = border;
      });
      sheet.getRow(vatRow).height = 42;
      r += 3;

      // ── Prepared by / Checked by (plain text, no line, no dots) ──
      const prepRow = r;
      sheet.getCell(prepRow, 1).value = "Prepared by:";
      sheet.getCell(prepRow, 1).font = { name: FONT, size: 12 };

      const checkedLabelCol = Math.max(baseCols + 1, totalCols - 1);
      sheet.getCell(prepRow, checkedLabelCol).value = "Checked by:";
      sheet.getCell(prepRow, checkedLabelCol).font = { name: FONT, size: 12 };
      sheet.getRow(prepRow).height = 24;
      r += 4;

      // ── Special Reasons / Note boxes — kept as two SEPARATE boxes with a
      // real gap between them (left box only spans the item columns, right
      // box only spans the last column), matching the paper form exactly ──
      const notesRow = r;
      sheet.mergeCells(notesRow, 1, notesRow + 3, baseCols);
      const notesCell = sheet.getCell(notesRow, 1);
      notesCell.value =
        "SPECIAL REASONS (IF ANY)\n" +
        `Quotation Called from (${suppliers.length}) Suppliers, \n` +
        `quoted only (${quoted.length + lateQuoted.length}),\n` +
        "All prices are without all Taxes";
      notesCell.font = { name: FONT, size: 12 };
      notesCell.alignment = { horizontal: "left", vertical: "top", wrapText: true };
      borderRange(notesRow, 1, notesRow + 3, baseCols);

      sheet.mergeCells(notesRow, totalCols, notesRow + 3, totalCols);
      const noteCell = sheet.getCell(notesRow, totalCols);
      noteCell.value = "Note:-\nPlease see quotation \nfor more details";
      noteCell.font = { name: FONT, size: 12 };
      noteCell.alignment = { horizontal: "center", vertical: "top", wrapText: true };
      borderRange(notesRow, totalCols, notesRow + 3, totalCols);

      sheet.getRow(notesRow).height = 90;

      // ── Column widths ──
      sheet.getColumn(1).width = 7;
      sheet.getColumn(2).width = 9;
      sheet.getColumn(3).width = 24;
      for (let i = 0; i < suppliers.length; i++) {
        sheet.getColumn(baseCols + 1 + i).width = 30;
      }

      // ── Limit the printed page to just the content, matching the paper form ──
      sheet.pageSetup.printArea = `A1:${colLetter(totalCols)}${notesRow + 3}`;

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