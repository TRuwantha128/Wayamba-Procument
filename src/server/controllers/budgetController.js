import { budgetService } from "../services/budgetService.js";
import { budgetReportService } from "../services/budgetReportService.js";
import { asyncHandler } from "../utils/asyncHandler.js";

export const budgetController = {
  meta: asyncHandler(async (req, res) => {
    res.json(await budgetService.meta(req.user));
  }),

  list: asyncHandler(async (req, res) => {
    res.json(await budgetService.listForManager(req.user, {
      yearId: req.query.year_id || null,
      fundingSource: String(req.query.funding_source || "MPP").toUpperCase(),
    }));
  }),

  accounts: asyncHandler(async (req, res) => {
    res.json({ accounts: await budgetService.listAccounts(req.user, String(req.query.funding_source || "MPP").toUpperCase()) });
  }),

  create: asyncHandler(async (req, res) => {
    res.status(201).json(await budgetService.create(req.user, req.body));
  }),

  update: asyncHandler(async (req, res) => {
    res.json(await budgetService.update(req.user, req.params.id, req.body));
  }),

  remove: asyncHandler(async (req, res) => {
    res.json(await budgetService.remove(req.user, req.params.id));
  }),

  commitments: asyncHandler(async (req, res) => {
    res.json({ commitments: await budgetService.commitments(req.user, req.params.id) });
  }),

  mine: asyncHandler(async (req, res) => {
    res.json(await budgetService.mine(req.user, req.query.year_id || null));
  }),

  reset: asyncHandler(async (req, res) => {
    res.json({ year: await budgetService.reset(req.user, req.body || {}) });
  }),

  updateSettings: asyncHandler(async (req, res) => {
    res.json(await budgetService.updateSettings(req.user, req.body || {}));
  }),

  check: asyncHandler(async (req, res) => {
    res.json(await budgetService.check(req.user, req.query.funding_source, req.query.amount));
  }),

  forRequest: asyncHandler(async (req, res) => {
    res.json(await budgetService.forRequest(req.user, req.params.requestId));
  }),

  report: asyncHandler(async (req, res) => {
    const format = String(req.query.format || "xlsx").toLowerCase();
    const opts = {
      yearId: req.query.year_id || null,
      fundingSource: req.query.funding_source ? String(req.query.funding_source).toUpperCase() : "ALL",
      budgetId: req.query.budget_id || null,
    };
    const stamp = new Date().toISOString().slice(0, 10);
    if (format === "pdf") {
      const buffer = await budgetReportService.pdf(req.user, opts);
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename="budget-report-${stamp}.pdf"`);
      return res.send(buffer);
    }
    const buffer = await budgetReportService.excel(req.user, opts);
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename="budget-report-${stamp}.xlsx"`);
    return res.send(Buffer.from(buffer));
  }),

  flags: asyncHandler(async (req, res) => {
    const ids = String(req.query.ids || "").split(",").filter(Boolean);
    res.json({ flags: await budgetService.flags(req.user, ids) });
  }),
};
