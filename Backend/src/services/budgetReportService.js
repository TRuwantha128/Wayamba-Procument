import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import ExcelJS from "exceljs";
import PDFDocument from "pdfkit";
import { budgetService } from "./budgetService.js";
import { budgetRepository as repo } from "../repositories/budgetRepository.js";
import { ApiError } from "../utils/apiError.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LOGO = path.join(__dirname, "../assets/university-logo.jpeg");

const LABELS = { MPP: "MPP (Master Procurement Plan)", SELF_FUND: "Self Fund", SPECIAL_FUND: "Special Fund" };
const NAVY = "1E3A8A";
const num = (v) => (Number.isFinite(parseFloat(v)) ? parseFloat(v) : 0);
const rs = (n) => `Rs. ${num(n).toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fmtDate = (d) => (d ? new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "");
const roleLabel = (r) => String(r || "").replace(/_/g, " ").toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());

const orderTree = (budgets) => {
  const ids = new Set(budgets.map((b) => b.id));
  const kids = new Map();
  budgets.forEach((b) => {
    const key = b.parent_budget_id && ids.has(b.parent_budget_id) ? b.parent_budget_id : 0;
    if (!kids.has(key)) kids.set(key, []);
    kids.get(key).push(b);
  });
  const out = [];
  const walk = (key, depth) => (kids.get(key) || []).forEach((b) => { out.push({ ...b, depth }); walk(b.id, depth + 1); });
  walk(0, 0);
  return out;
};

const requestState = (r) => {
  if (r.released) return "Released (rejected)";
  if (r.actual !== null && r.pending > 0) return "Part spent";
  if (r.actual !== null) return "Spent";
  return "Reserved";
};

async function collect(user, { yearId, fundingSource, budgetId }) {
  const meta = await budgetService.meta(user);
  if (budgetId) {
    const b = await repo.getBudget(budgetId);
    if (!b) throw new ApiError(404, "Budget not found");
    const commitments = await budgetService.commitments(user, budgetId);
    const year = await repo.getYear(b.year_id);
    let tree;
    if (meta.can_manage) {
      tree = (await budgetService.listForManager(user, { yearId: b.year_id, fundingSource: b.funding_source })).budgets;
    } else {
      tree = (await budgetService.mine(user, b.year_id)).budgets.filter((x) => x.funding_source === b.funding_source);
    }
    const own = tree.find((x) => x.id === Number(budgetId));
    const keep = new Set([Number(budgetId)]);
    let grew = true;
    while (grew) {
      grew = false;
      tree.forEach((x) => {
        if (x.parent_budget_id && keep.has(x.parent_budget_id) && !keep.has(x.id)) { keep.add(x.id); grew = true; }
      });
    }
    const branch = tree.filter((x) => keep.has(x.id)).map((x) => (x.id === Number(budgetId) ? { ...x, parent_budget_id: null } : x));
    return {
      year,
      title: `${own?.holder.name || b.holder_name} — ${LABELS[b.funding_source] || b.funding_source}`,
      sections: [{ source: b.funding_source, budgets: orderTree(branch), requests: commitments.map((c) => ({ ...c, budget_holder: own?.holder.name })) }],
    };
  }

  if (!meta.can_manage) throw new ApiError(403, "You do not have permission to export budget reports");
  const sources = fundingSource && fundingSource !== "ALL" ? [fundingSource] : meta.funding_sources.map((f) => f.key);
  let year = null;
  const sections = [];
  for (const source of sources) {
    const data = await budgetService.listForManager(user, { yearId, fundingSource: source });
    year = data.year;
    const requests = [];
    for (const b of data.budgets) {
      const rows = await budgetService.commitments(user, b.id);
      rows.forEach((r) => requests.push({ ...r, budget_holder: b.holder.name }));
    }
    sections.push({ source, budgets: orderTree(data.budgets), requests });
  }
  return { year, title: "Budget Report", sections };
}

const topTotals = (budgets) => {
  const tops = budgets.filter((b) => b.depth === 0);
  return {
    allocated: tops.reduce((s, b) => s + b.allocated, 0),
    reserved: budgets.reduce((s, b) => s + b.reserved, 0),
    spent: budgets.reduce((s, b) => s + b.spent, 0),
    available: tops.reduce((s, b) => s + b.allocated, 0) - budgets.reduce((s, b) => s + b.reserved + b.spent, 0),
  };
};

export const budgetReportService = {
  async excel(user, opts) {
    const data = await collect(user, opts);
    const wb = new ExcelJS.Workbook();
    wb.creator = "Wayamba University Procurement System";
    wb.created = new Date();

    const border = { top: { style: "thin", color: { argb: "FFD1D5DB" } }, bottom: { style: "thin", color: { argb: "FFD1D5DB" } }, left: { style: "thin", color: { argb: "FFD1D5DB" } }, right: { style: "thin", color: { argb: "FFD1D5DB" } } };
    const money = '"Rs. "#,##0.00;[Red]-"Rs. "#,##0.00';

    const header = (ws, cols, title, subtitle) => {
      ws.mergeCells(1, 1, 1, cols);
      ws.getCell(1, 1).value = "Wayamba University of Sri Lanka";
      ws.getCell(1, 1).font = { bold: true, size: 14, color: { argb: `FF${NAVY}` } };
      ws.mergeCells(2, 1, 2, cols);
      ws.getCell(2, 1).value = title;
      ws.getCell(2, 1).font = { bold: true, size: 12 };
      ws.mergeCells(3, 1, 3, cols);
      ws.getCell(3, 1).value = subtitle;
      ws.getCell(3, 1).font = { size: 10, color: { argb: "FF6B7280" } };
    };

    const tableHead = (ws, rowNo, labels) => {
      const row = ws.getRow(rowNo);
      labels.forEach((l, i) => {
        const c = row.getCell(i + 1);
        c.value = l;
        c.font = { bold: true, color: { argb: "FFFFFFFF" } };
        c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: `FF${NAVY}` } };
        c.alignment = { vertical: "middle", horizontal: i >= 3 ? "right" : "left", wrapText: true };
        c.border = border;
      });
      row.height = 22;
    };

    const yearText = data.year ? `${data.year.label} · ${fmtDate(data.year.starts_on)} – ${data.year.ends_on ? fmtDate(data.year.ends_on) : "present"}` : "";
    const generated = `Generated ${fmtDate(new Date())} by ${user.name || user.email || "system"}`;

    for (const sec of data.sections) {
      const ws = wb.addWorksheet((LABELS[sec.source] || sec.source).slice(0, 28), { views: [{ state: "frozen", ySplit: 5 }] });
      ws.columns = [{ width: 36 }, { width: 22 }, { width: 26 }, { width: 18 }, { width: 18 }, { width: 18 }, { width: 18 }, { width: 18 }, { width: 10 }];
      header(ws, 9, `${data.title} — ${LABELS[sec.source] || sec.source}`, `${yearText}   |   ${generated}`);
      tableHead(ws, 5, ["Account", "Role", "Comes out of", "Allocated", "Given below", "Reserved", "Spent (PO)", "Available", "Requests"]);
      const byId = new Map(sec.budgets.map((b) => [b.id, b]));
      let r = 6;
      sec.budgets.forEach((b) => {
        const row = ws.getRow(r++);
        row.values = [
          `${"    ".repeat(b.depth)}${b.depth ? "↳ " : ""}${b.holder.name}`,
          roleLabel(b.holder.role),
          b.parent_budget_id ? byId.get(b.parent_budget_id)?.holder.name || "" : "—",
          b.allocated, b.sub_allocated, b.reserved, b.spent, b.available, b.request_count,
        ];
        row.eachCell((c, i) => {
          c.border = border;
          if (i >= 4 && i <= 8) c.numFmt = money;
          if (b.depth === 0) c.font = { bold: true };
        });
        if (b.available < 0) row.getCell(8).font = { bold: true, color: { argb: "FFB91C1C" } };
        if (b.members?.length) {
          const m = ws.getRow(r++);
          m.getCell(1).value = `${"    ".repeat(b.depth + 1)}Accounts under: ${b.members.map((x) => x.name).join(", ")}`;
          m.getCell(1).font = { italic: true, size: 9, color: { argb: "FF6B7280" } };
          ws.mergeCells(m.number, 1, m.number, 9);
        }
      });
      const t = topTotals(sec.budgets);
      const tr = ws.getRow(r + 1);
      tr.values = ["TOTAL", "", "", t.allocated, "", t.reserved, t.spent, t.available, ""];
      tr.eachCell((c, i) => {
        c.font = { bold: true };
        c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE0E7FF" } };
        c.border = border;
        if (i >= 4 && i <= 8) c.numFmt = money;
      });
    }

    const rq = wb.addWorksheet("Requests", { views: [{ state: "frozen", ySplit: 5 }] });
    rq.columns = [{ width: 22 }, { width: 18 }, { width: 24 }, { width: 24 }, { width: 40 }, { width: 18 }, { width: 18 }, { width: 18 }, { width: 18 }, { width: 14 }, { width: 14 }];
    header(rq, 11, `${data.title} — Requests`, `${yearText}   |   ${generated}`);
    tableHead(rq, 5, ["Request", "Fund", "Budget of", "Requester", "Items", "Estimate", "PO amount", "Still reserved", "State", "Over-budget", "Submitted"]);
    let rr = 6;
    data.sections.forEach((sec) => sec.requests.forEach((q) => {
      const row = rq.getRow(rr++);
      row.values = [
        q.request_id, sec.source, q.budget_holder || "", q.requester.name, q.items || "",
        q.estimate, q.actual ?? "", q.actual === null ? (q.released ? 0 : q.estimate) : q.pending || 0,
        requestState(q), q.over_budget_ack ? "Yes" : "", q.created_at ? new Date(q.created_at) : "",
      ];
      row.eachCell((c, i) => {
        c.border = border;
        if (i >= 6 && i <= 8) c.numFmt = money;
        if (i === 11) c.numFmt = "dd mmm yyyy";
      });
      if (q.actual !== null && q.actual > q.estimate) row.getCell(7).font = { bold: true, color: { argb: "FFB91C1C" } };
      if (q.over_budget_ack) row.getCell(10).font = { bold: true, color: { argb: "FFC2410C" } };
    }));
    if (rr === 6) rq.getCell(6, 1).value = "No requests have used these budgets yet.";

    return wb.xlsx.writeBuffer();
  },

  async pdf(user, opts) {
    const data = await collect(user, opts);
    const doc = new PDFDocument({ size: "A4", layout: "landscape", margin: 36, bufferPages: true });
    const chunks = [];
    doc.on("data", (c) => chunks.push(c));
    const done = new Promise((resolve) => doc.on("end", () => resolve(Buffer.concat(chunks))));

    const W = doc.page.width - 72;
    const navy = `#${NAVY}`;
    const yearText = data.year ? `${data.year.label}  ·  ${fmtDate(data.year.starts_on)} – ${data.year.ends_on ? fmtDate(data.year.ends_on) : "present"}` : "";

    const drawHeader = (subtitle) => {
      if (fs.existsSync(LOGO)) doc.image(LOGO, 36, 28, { width: 44 });
      doc.fillColor(navy).font("Helvetica-Bold").fontSize(15).text("Wayamba University of Sri Lanka", 90, 30, { lineBreak: false });
      doc.fillColor("#111827").font("Helvetica-Bold").fontSize(11).text(subtitle, 90, 50, { lineBreak: false });
      doc.fillColor("#6B7280").font("Helvetica").fontSize(9).text(`${yearText}   ·   Generated ${fmtDate(new Date())}`, 90, 66, { lineBreak: false });
      doc.moveTo(36, 86).lineTo(36 + W, 86).strokeColor(navy).lineWidth(1.5).stroke();
      doc.y = 96;
    };

    const table = (cols, rows, opts2 = {}) => {
      const rowH = 18;
      const drawHead = () => {
        let x = 36;
        const hy = doc.y;
        doc.rect(36, hy, W, rowH + 2).fill(navy);
        doc.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(8.5);
        cols.forEach((c) => {
          doc.text(c.label, x + 4, hy + 6, { width: c.w - 8, align: c.align || "left", lineBreak: false });
          x += c.w;
        });
        doc.y = hy + rowH + 2;
      };
      drawHead();
      rows.forEach((r, idx) => {
        if (doc.y + rowH > doc.page.height - 50) {
          doc.addPage();
          drawHeader(opts2.subtitle || "");
          drawHead();
        }
        const y = doc.y;
        if (r.__total) doc.rect(36, y, W, rowH).fill("#E0E7FF");
        else if (idx % 2 === 1) doc.rect(36, y, W, rowH).fill("#F8FAFC");
        let x = 36;
        cols.forEach((c) => {
          const v = r[c.key];
          const isNeg = c.money && num(v) < 0;
          const cellText = c.money ? (v === "" || v === null || v === undefined ? "—" : rs(v)) : String(v ?? "");
          doc.fillColor(isNeg ? "#B91C1C" : r.__muted ? "#6B7280" : "#111827")
            .font(r.__bold || r.__total ? "Helvetica-Bold" : "Helvetica");
          let size = 8.5;
          if (c.money) {
            doc.fontSize(size);
            while (size > 6 && doc.widthOfString(cellText) > c.w - 8) {
              size -= 0.25;
              doc.fontSize(size);
            }
          }
          doc.fontSize(size)
            .text(cellText, x + 4, y + 5 + (8.5 - size) / 2, {
              width: c.w - 8, align: c.align || "left", lineBreak: false, ellipsis: true, height: rowH - 5,
            });
          x += c.w;
        });
        doc.moveTo(36, y + rowH).lineTo(36 + W, y + rowH).strokeColor("#E5E7EB").lineWidth(0.5).stroke();
        doc.y = y + rowH;
      });
      doc.y += 10;
    };

    let first = true;
    for (const sec of data.sections) {
      if (!first) doc.addPage();
      first = false;
      const subtitle = `${data.title} — ${LABELS[sec.source] || sec.source}`;
      drawHeader(subtitle);

      const t = topTotals(sec.budgets);
      const cards = [["Total allocated", t.allocated], ["Reserved", t.reserved], ["Spent (PO)", t.spent], ["Available", t.available]];
      const cw = (W - 30) / 4;
      const cardTop = doc.y;
      cards.forEach(([label, value], i) => {
        const x = 36 + i * (cw + 10);
        doc.roundedRect(x, cardTop, cw, 44, 6).fillAndStroke("#F8FAFC", "#E5E7EB");
        doc.fillColor("#6B7280").font("Helvetica-Bold").fontSize(7.5).text(label.toUpperCase(), x + 10, cardTop + 8, { width: cw - 20, lineBreak: false });
        doc.fillColor(value < 0 ? "#B91C1C" : i === 3 ? "#15803D" : "#111827").font("Helvetica-Bold").fontSize(12).text(rs(value), x + 10, cardTop + 22, { width: cw - 20, lineBreak: false });
      });
      doc.y = cardTop + 58;

      const byId = new Map(sec.budgets.map((b) => [b.id, b]));
      const rows = [];
      sec.budgets.forEach((b) => {
        rows.push({
          account: `${"   ".repeat(b.depth)}${b.depth ? "> " : ""}${b.holder.name}`,
          role: roleLabel(b.holder.role),
          parent: b.parent_budget_id ? byId.get(b.parent_budget_id)?.holder.name || "" : "—",
          allocated: b.allocated, sub: b.sub_allocated, reserved: b.reserved, spent: b.spent, available: b.available,
          __bold: b.depth === 0,
        });
        if (b.members?.length) {
          rows.push({ account: `${"   ".repeat(b.depth + 1)}Accounts under: ${b.members.map((m) => m.name).join(", ")}`, __muted: true, allocated: "", sub: "", reserved: "", spent: "", available: "" });
        }
      });
      if (!rows.length) rows.push({ account: "No budgets in this funding source.", __muted: true, allocated: "", sub: "", reserved: "", spent: "", available: "" });
      table([
        { key: "account", label: "Account", w: W * 0.2 },
        { key: "role", label: "Role", w: W * 0.1 },
        { key: "parent", label: "Comes out of", w: W * 0.12 },
        { key: "allocated", label: "Allocated", w: W * 0.12, align: "right", money: true },
        { key: "sub", label: "Given below", w: W * 0.11, align: "right", money: true },
        { key: "reserved", label: "Reserved", w: W * 0.11, align: "right", money: true },
        { key: "spent", label: "Spent (PO)", w: W * 0.12, align: "right", money: true },
        { key: "available", label: "Available", w: W * 0.12, align: "right", money: true },
      ], rows, { subtitle });

      if (sec.requests.length) {
        if (doc.y + 60 > doc.page.height - 50) { doc.addPage(); drawHeader(subtitle); }
        const ty = doc.y;
        doc.fillColor(navy).font("Helvetica-Bold").fontSize(10).text("Requests on these budgets", 36, ty, { lineBreak: false });
        doc.y = ty + 18;
        table([
          { key: "request", label: "Request", w: W * 0.13 },
          { key: "holder", label: "Budget of", w: W * 0.13 },
          { key: "requester", label: "Requester", w: W * 0.13 },
          { key: "items", label: "Items", w: W * 0.18 },
          { key: "estimate", label: "Estimate", w: W * 0.12, align: "right", money: true },
          { key: "actual", label: "PO amount", w: W * 0.12, align: "right", money: true },
          { key: "state", label: "State", w: W * 0.1 },
          { key: "date", label: "Submitted", w: W * 0.09 },
        ], sec.requests.map((q) => ({
          request: `${q.request_id}${q.over_budget_ack ? " *" : ""}`,
          holder: q.budget_holder || "",
          requester: q.requester.name,
          items: q.items || "",
          estimate: q.estimate,
          actual: q.actual ?? "",
          state: requestState(q),
          date: fmtDate(q.created_at),
        })), { subtitle });
        doc.fillColor("#6B7280").font("Helvetica").fontSize(8).text("* Submitted with an over-budget warning", 36, doc.y);
      }
    }

    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      doc.page.margins.bottom = 0;
      doc.fillColor("#9CA3AF").font("Helvetica").fontSize(8)
        .text(`Page ${i + 1} of ${range.count}  ·  Procurement System`, 36, doc.page.height - 30, { width: W, align: "center", lineBreak: false });
    }
    doc.end();
    return done;
  },
};
