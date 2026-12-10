import { procurementService } from "../services/procurementService.js";
import { purchaseRequestService } from "../services/purchaseRequestService.js";
import { asyncHandler } from "../utils/asyncHandler.js";

export const procurementController = {
  createSupplier: asyncHandler(async (req, res) => {
    const supplier = await procurementService.createSupplier(req.user, req.body);
    res.status(201).json(supplier);
  }),

  listSuppliers: asyncHandler(async (req, res) => {
    const suppliers = await procurementService.listSuppliers(req.user, req.query.category);
    res.json(suppliers);
  }),

  startJob: asyncHandler(async (req, res) => {
    const job = await procurementService.chooseMethodAndCreateJob(
      req.user,
      Number(req.params.requestId),
      req.body.method || req.body.procurementMethod,
    );
    res.status(201).json(job);
  }),

  createBulkJob: asyncHandler(async (req, res) => {
    const job = await procurementService.createBulkJob(req.user, {
      requestIds: req.body.requestIds,
      itemIds: req.body.itemIds,
      procurementMethod: req.body.procurementMethod,
      clerkId: Number(req.body.clerkId),
    });
    res.status(201).json(job);
  }),

  assignClerk: asyncHandler(async (req, res) => {
    const job = await procurementService.assignSubjectClerk(
      req.user,
      Number(req.params.jobId),
      Number(req.body.clerkId),
    );
    res.json(job);
  }),

  setMethod: asyncHandler(async (req, res) => {
    const job = await procurementService.setProcurementMethod(
      req.user,
      Number(req.params.jobId),
      req.body.method || req.body.procurementMethod,
    );
    res.json(job);
  }),

  selectCategory: asyncHandler(async (req, res) => {
    const suppliers = await procurementService.selectSupplierCategory(
      req.user,
      Number(req.params.jobId),
      req.body.category,
    );
    res.json(suppliers);
  }),

  selectSuppliers: asyncHandler(async (req, res) => {
    const selected = await procurementService.selectSuppliers(
      req.user,
      Number(req.params.jobId),
      req.body.supplierIds || req.body.supplier_ids || [],
    );
    res.json(selected);
  }),

  generateLetters: asyncHandler(async (req, res) => {
    const result = await procurementService.generateQuotationLetters(
      req.user,
      Number(req.params.jobId),
      req.body,
      req.get("origin") || `${req.protocol}://${req.get("host")}`,
      Array.isArray(req.files) ? req.files : [],
    );
    res.json(result);
  }),

  listJobs: asyncHandler(async (req, res) => {
    const jobs = await procurementService.listJobs(req.user);
    res.json(jobs);
  }),

  listAssignedJobs: asyncHandler(async (req, res) => {
    const jobs = await procurementService.listAssignedJobs(req.user);
    res.json(jobs);
  }),

  listClerks: asyncHandler(async (req, res) => {
    const clerks = await procurementService.listClerks(req.user);
    res.json(clerks);
  }),

  schedule: asyncHandler(async (req, res) => {
    const schedule = await procurementService.getProcurementSchedule(
      Number(req.params.jobId),
    );
    res.json(schedule);
  }),

  generatePurchaseRequest: asyncHandler(async (req, res) => {
    const result = await purchaseRequestService.generatePurchaseRequest(
      req.user,
      req.body,
    );
    res.status(201).json(result);
  }),
  sendScheduleToTecBoard: asyncHandler(async (req, res) => {
    const result = await procurementService.sendProcurementScheduleToTecBoard(
      req.user,
      Number(req.params.jobId),
    );
    res.status(201).json(result);
  }),
};