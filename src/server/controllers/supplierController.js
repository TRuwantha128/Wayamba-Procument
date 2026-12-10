import { supplierService } from "../services/supplierService.js";
import { asyncHandler } from "../utils/asyncHandler.js";

export const supplierController = {
  registerSupplier: asyncHandler(async (req, res) => {
    const result = await supplierService.registerSupplier(req.user, req.body);
    res.status(201).json(result);
  }),

  listSuppliers: asyncHandler(async (req, res) => {
    const { category } = req.query;
    const result = await supplierService.listSuppliers(req.user, category);
    res.json(result);
  }),

  getSupplier: asyncHandler(async (req, res) => {
    const result = await supplierService.getSupplier(req.user, Number(req.params.supplierId));
    res.json(result);
  }),

  updateSupplier: asyncHandler(async (req, res) => {
    const result = await supplierService.updateSupplier(
      req.user,
      Number(req.params.supplierId),
      req.body,
    );
    res.json(result);
  }),

  reactivateSupplier: asyncHandler(async (req, res) => {
    const result = await supplierService.setSupplierActive(
      req.user,
      Number(req.params.supplierId),
      true,
    );
    res.json(result);
  }),

  deleteSupplier: asyncHandler(async (req, res) => {
    const result = await supplierService.deleteSupplier(req.user, Number(req.params.supplierId));
    res.json(result);
  }),

  listCategories: asyncHandler(async (req, res) => {
    const result = await supplierService.listCategories();
    res.json(result);
  }),

  createCategory: asyncHandler(async (req, res) => {
    const result = await supplierService.createCategory(req.user, req.body.name);
    res.status(201).json(result);
  }),

  renameCategory: asyncHandler(async (req, res) => {
    const result = await supplierService.renameCategory(req.user, Number(req.params.categoryId), req.body.name);
    res.json(result);
  }),

  deleteCategory: asyncHandler(async (req, res) => {
    const result = await supplierService.deleteCategory(req.user, Number(req.params.categoryId));
    res.json(result);
  }),

  deactivateSupplier: asyncHandler(async (req, res) => {
    const result = await supplierService.deactivateSupplier(
      req.user,
      Number(req.params.supplierId),
    );
    res.json(result);
  }),
};