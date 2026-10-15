import path from "path";
  import fs from "fs";
  import { fileURLToPath } from "url";
  import ExcelJS from "exceljs";
  import { quotationRepository } from "../repositories/Quotationrepository.js";
  import { jobRepository } from "../repositories/jobRepository.js";
  import { ApiError } from "../utils/apiError.js";
  import { fileExists, pipeStoredFile, removeStoredFile } from "../utils/storage.js";
  import { supplierQuotationRepository } from "../repositories/supplierQuotationRepository.js";

  const __dirname = path.dirname(fileURLToPath(import.meta.url));

  // Threshold that decides Major vs Minor Committee, based on the
  // original request's estimated cost (NOT the quoted/negotiated total).
  const MAJOR_COMMITTEE_THRESHOLD = 10_000_000;

  const SUPPLY_PERMS = ["VIEW_PROCUREMENT", "MANAGE_QUOTATIONS", "MANAGE_SUPPLIERS"];
  const REVIEW_PERMS = ["TEC_BOARD_ACCESS", "COMMITTEE_ACCESS", "MANAGE_PURCHASE_ORDERS", "VIEW_ALL_PURCHASE_ORDERS"];
  const userPerms = (user) => (user?.permissions || []).map((p) => String(p).toUpperCase());

  export const quotationService = {
    async assertJobAccess(user, jobId, write = false) {
      const job = await jobRepository.findById(jobId);
      if (!job) throw new ApiError(404, "Job not found");
      const perms = userPerms(user);
      const supply = SUPPLY_PERMS.some((p) => perms.includes(p));
      const assigned = job.assigned_clerk_id && Number(job.assigned_clerk_id) === Number(user?.id);
      if (supply || assigned) return job;
      if (!write && (user?.is_admin || REVIEW_PERMS.some((p) => perms.includes(p)))) return job;
      throw new ApiError(403, "You don't have access to this job's quotations");
    },

    async getSchedule(jobId) {
      const data = await quotationRepository.getJobWithSuppliers(jobId);
      if (!data) throw { status: 404, message: "Job not found" };

      const itemPrices = await quotationRepository.getItemPricesForJob(jobId);
      const requests = await quotationRepository.getQuotationRequests(jobId);
      const onlineSubmissions = await supplierQuotationRepository.submissionsForJob(jobId);
      const requestExtras = await supplierQuotationRepository.requestExtrasForJob(jobId);

      const suppliersWithDocs = await Promise.all(
        (data.suppliers || []).map(async (s) => {
          const docs = await quotationRepository.getDocumentsByJobAndSupplier(jobId, s.id);
          const supplierItemPrices = itemPrices.filter((p) => Number(p.supplier_id) === Number(s.id));
          const request = requests.find((r) => Number(r.supplier_id) === Number(s.id));
          return {
            ...s,
            documents: docs,
            item_prices: supplierItemPrices,
            submission_deadline: request?.submission_deadline || null,
            request_sent_at: request?.sent_at || null,
            online_submission: onlineSubmissions.find((o) => Number(o.supplier_id) === Number(s.id)) || null,
            late_allowed_until: requestExtras.find((r) => Number(r.supplier_id) === Number(s.id))?.late_allowed_until || null,
            late_allowed_by_name: requestExtras.find((r) => Number(r.supplier_id) === Number(s.id))?.late_allowed_by_name || null,
            has_portal_login: !!requestExtras.find((r) => Number(r.supplier_id) === Number(s.id))?.has_portal_login,
            has_letter: !!requestExtras.find((r) => Number(r.supplier_id) === Number(s.id))?.has_letter,
          };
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
          if (!ip.requestItemId) continue;
          const row = await quotationRepository.upsertItemPrice(
            jobId,
            supplierId,
            ip.purchaseRequestId,
            ip.requestItemId,
            ip.unitPrice,
            ip.quantity,
            ip.vatPercentage,
            ip.vatReceived,
            { brand: ip.brand, model: ip.model, countryOfOrigin: ip.countryOfOrigin }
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

    async serveDocument(user, docId, res) {
      const doc = await quotationRepository.getDocumentById(docId);
      if (!doc) throw { status: 404, message: "Document not found" };
      await this.assertJobAccess(user, doc.job_id);
      if (!(await fileExists(doc.file_path))) throw { status: 404, message: "File not found on disk" };
      const inlineTypes = ["application/pdf", "image/jpeg", "image/jpg", "image/png", "image/gif", "image/webp"];
      const safeName = String(doc.original_name || "document").replace(/[^\x20-\x7E]|["\\]/g, "_");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader(
        "Content-Disposition",
        `${inlineTypes.includes(doc.file_type) ? "inline" : "attachment"}; filename="${safeName}"`
      );
      if (doc.file_type) res.type(inlineTypes.includes(doc.file_type) ? doc.file_type : "application/octet-stream");
      await pipeStoredFile(res, doc.file_path);
    },

    async deleteDocument(jobId, docId) {
      const doc = await quotationRepository.deleteDocument(jobId, docId);
      if (!doc) throw { status: 404, message: "Document not found" };
      if (doc.file_path) await removeStoredFile(doc.file_path);
      return { success: true };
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

      const deadlines = await quotationRepository.getSubmissionDeadlines(jobId);
      const deadlineMap = {};
      deadlines.forEach((d) => {
        deadlineMap[Number(d.supplier_id)] = d.submission_deadline;
      });

      const dayOnly = (v) => {
        const d = new Date(v);
        return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
      };

      const isLate = (s) => {
        if (!s.quotation_received || !s.submission_date) return false;
        const deadline = deadlineMap[Number(s.id)];
        if (!deadline) return false;
        return dayOnly(s.submission_date) > dayOnly(deadline);
      };

      const quoted = suppliers.filter((s) => s.quotation_received && !isLate(s));
      const lateQuoted = suppliers.filter((s) => s.quotation_received && isLate(s));
      const notQuoted = suppliers.filter((s) => !s.quotation_received);

      const estimatedCost = parseFloat(data.estimated_cost || 0);
      const committeeType = estimatedCost > MAJOR_COMMITTEE_THRESHOLD ? "Major" : "Minor";

      const jobNumber = data.job_number || "";
      const jnParts = jobNumber.split("/");
      const year = jnParts[0] || "";
      const method = jnParts[2] || data.procurement_method || "";
      const serial = jnParts[3] || "";
      const quotationNo = year && serial ? `${year}/${serial}` : jobNumber;
      const committeeLabel = `${committeeType} Committee:-${jobNumber}`;
      const fileNoLabel = `File No:-${jobNumber}`;
      const sheetName = (method && serial ? `${method}-${serial}` : "Price Schedule").replace(/[\\/*?:[\]]/g, "-").slice(0, 31);

      const thin = { style: "thin" };
      const border = { top: thin, left: thin, bottom: thin, right: thin };
      const solid = (argb) => ({ type: "pattern", pattern: "solid", fgColor: { argb } });
      const headerFill = solid("FFD9D9D9");
      const reasonFill = solid("FFD9D9D9");
      const noteFill = solid("FFBFBFBF");
      const FONT = "Times New Roman";
      const font = (extra = {}) => ({ name: FONT, size: 12, ...extra });

      const tableSuppliers = quoted;
      const baseCols = 3;
      const supplierCols = Math.max(tableSuppliers.length, 1);
      const totalCols = baseCols + supplierCols;

      const workbook = new ExcelJS.Workbook();
      const sheet = workbook.addWorksheet(sheetName);

      sheet.pageSetup = {
        paperSize: 9,
        orientation: "portrait",
        fitToPage: true,
        fitToWidth: 1,
        fitToHeight: 1,
        margins: { left: 0.7, right: 0.7, top: 0.75, bottom: 0.75, header: 0.3, footer: 0.3 },
      };

      const colLetter = (n) => {
        let s = "";
        while (n > 0) {
          const rem = (n - 1) % 26;
          s = String.fromCharCode(65 + rem) + s;
          n = Math.floor((n - 1) / 26);
        }
        return s;
      };

      const borderRange = (r1, c1, r2, c2) => {
        for (let rr = r1; rr <= r2; rr++) {
          for (let cc = c1; cc <= c2; cc++) {
            sheet.getCell(rr, cc).border = border;
          }
        }
      };

      const fillRange = (r1, c1, r2, c2, fill) => {
        for (let rr = r1; rr <= r2; rr++) {
          for (let cc = c1; cc <= c2; cc++) {
            sheet.getCell(rr, cc).fill = fill;
          }
        }
      };

      const writeLine = (row, value, fontOpts = {}, alignment = { horizontal: "left" }) => {
        sheet.mergeCells(row, 1, row, totalCols);
        const cell = sheet.getCell(row, 1);
        cell.value = value;
        cell.font = font(fontOpts);
        cell.alignment = alignment;
      };

      const money = (n) =>
        Number(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

      let counter = 0;
      const numbered = (list) => list.map((s) => `${++counter}. ${s.name}`).join("    ");

      let r = 1;

      sheet.getCell(r, 1).value = committeeLabel;
      sheet.getCell(r, 1).font = font();
      const fileCell = sheet.getCell(r, totalCols);
      fileCell.value = fileNoLabel;
      fileCell.font = font();
      fileCell.alignment = { horizontal: "center", vertical: "middle" };
      fileCell.border = border;
      sheet.getRow(r).height = 16.2;
      r += 2;

      sheet.getCell(r, 1).value = `Quotation No.${quotationNo}`;
      sheet.getCell(r, 1).font = font();
      r += 2;

      sheet.getCell(r, 1).value = "WAYAMBA UNIVERSITY OF SRI LANKA";
      sheet.getCell(r, 1).font = font();
      r++;
      sheet.getCell(r, 1).value = "KULIYAPITIYA";
      sheet.getCell(r, 1).font = font();
      r += 2;

      const itemTitle = items.map((i) => i.item_name).join(", ");
      writeLine(r, "Purchasing of " + itemTitle, { bold: true, italic: true, underline: true }, { horizontal: "center" });
      sheet.getRow(r).height = 16.2;
      r += 2;

      writeLine(r, "Quotation were collected from following companies", { bold: true, underline: true });
      r += 2;

      writeLine(r, "Quoted", { bold: true, underline: true });
      r++;
      writeLine(r, quoted.length ? numbered(quoted) : "None");
      r += 2;

      if (lateQuoted.length > 0) {
        writeLine(r, "Late", { bold: true, underline: true });
        r++;
        writeLine(r, numbered(lateQuoted));
        r += 2;
      }

      writeLine(r, "Not Quoted", { bold: true, underline: true });
      r++;
      writeLine(r, notQuoted.length ? numbered(notQuoted) : "None");
      r += 2;

      const headerRow = r;
      sheet.getCell(headerRow, 1).value = "Item no";
      sheet.getCell(headerRow, 2).value = "Qty";
      sheet.getCell(headerRow, 3).value = "Item & Specification \ncalled for";
      if (tableSuppliers.length) {
        tableSuppliers.forEach((s, i) => {
          sheet.getCell(headerRow, baseCols + 1 + i).value = `${s.name}\n(Rs.)`;
        });
      } else {
        sheet.getCell(headerRow, baseCols + 1).value = "No quotations received\n(Rs.)";
      }
      for (let c = 1; c <= totalCols; c++) {
        const cell = sheet.getCell(headerRow, c);
        cell.font = font({ bold: true });
        cell.alignment = { horizontal: "center", vertical: "top", wrapText: true };
        cell.fill = headerFill;
        cell.border = border;
      }
      sheet.getRow(headerRow).height = 46.8;
      r++;

      items.forEach((item, idx) => {
        const dataRow = r;
        const noCell = sheet.getCell(dataRow, 1);
        noCell.value = idx + 1;
        const qtyCell = sheet.getCell(dataRow, 2);
        qtyCell.value = Number(item.quantity) || 1;
        const nameCell = sheet.getCell(dataRow, 3);
        nameCell.value = item.item_name;
        [noCell, qtyCell].forEach((cell) => {
          cell.font = font();
          cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
          cell.border = border;
        });
        nameCell.font = font();
        nameCell.alignment = { horizontal: "left", vertical: "middle", wrapText: true };
        nameCell.border = border;

        for (let i = 0; i < supplierCols; i++) {
          const col = baseCols + 1 + i;
          const s = tableSuppliers[i];
          let cellText = "";
          if (s) {
            const ip = (s.item_prices || []).find(
              (p) => Number(p.request_item_id) === Number(item.id)
            );
            if (ip && ip.unit_price) {
              const qty = parseFloat(ip.quantity || item.quantity || 1);
              const priceLine = `${money(parseFloat(ip.unit_price) * qty)}${ip.vat_received ? " + VAT" : ""}`;
              const detailLine = [ip.brand, ip.model, ip.country_of_origin]
                .map((v) => (v || "").trim())
                .filter(Boolean)
                .join(", ");
              cellText = detailLine ? `${priceLine}\n${detailLine}` : priceLine;
            }
          }
          const cell = sheet.getCell(dataRow, col);
          cell.value = cellText;
          cell.font = font();
          cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
          cell.border = border;
        }

        sheet.getRow(dataRow).height = 61.5;
        r++;
      });

      const vatRow = r;
      borderRange(vatRow, 1, vatRow, baseCols);
      for (let i = 0; i < supplierCols; i++) {
        const col = baseCols + 1 + i;
        const s = tableSuppliers[i];
        const cell = sheet.getCell(vatRow, col);
        if (s) {
          const vatRegistered = (s.item_prices || []).some((ip) => ip.vat_received);
          cell.value = vatRegistered ? "VAT REGISTERED\nVAT CLAIM" : "NOT VAT REGISTERED";
        }
        cell.font = font();
        cell.alignment = { horizontal: "center", vertical: "top", wrapText: true };
        cell.fill = headerFill;
        cell.border = border;
      }
      sheet.getRow(vatRow).height = 30.6;
      r += 3;

      const prepRow = r;
      sheet.getCell(prepRow, 1).value = "Prepared by:";
      sheet.getCell(prepRow, 1).font = font();
      const checkedCell = sheet.getCell(prepRow, totalCols);
      checkedCell.value = "Checked by:";
      checkedCell.font = font();
      checkedCell.alignment = { horizontal: "left", vertical: "middle" };
      r += 3;

      const pad2 = (n) => String(n).padStart(2, "0");
      const notesRow = r;
      sheet.mergeCells(notesRow, 1, notesRow, baseCols);
      const reasonCell = sheet.getCell(notesRow, 1);
      reasonCell.value =
        "SPECIAL REASONS (IF ANY)\n" +
        `Quotation Called from (${pad2(suppliers.length)}) Suppliers, \n` +
        `quoted only (${pad2(quoted.length)}),\n` +
        "All prices are without all Taxes";
      reasonCell.font = font();
      reasonCell.alignment = { horizontal: "center", vertical: "top", wrapText: true };
      borderRange(notesRow, 1, notesRow, baseCols);
      fillRange(notesRow, 1, notesRow, baseCols, reasonFill);

      const noteCell = sheet.getCell(notesRow, totalCols);
      noteCell.value = "Note:-\nPlease see quotation \nfor more details";
      noteCell.font = font();
      noteCell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
      noteCell.border = border;
      noteCell.fill = noteFill;
      sheet.getRow(notesRow).height = 78.6;

      sheet.getColumn(1).width = 5.7;
      sheet.getColumn(2).width = 6.5;
      sheet.getColumn(3).width = 20.6;
      for (let i = 0; i < supplierCols; i++) {
        sheet.getColumn(baseCols + 1 + i).width = 25;
      }

      sheet.pageSetup.printArea = `A1:${colLetter(totalCols)}${notesRow}`;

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