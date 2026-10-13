import { supplierRepository } from "../repositories/supplierRepository.js";
import { ApiError } from "../utils/apiError.js";
import { USER_ROLES } from "../utils/constants.js";

const hasPerm = (user, p) => (user.permissions || []).map((x) => x.toUpperCase()).includes(p);
const isSupplyBranch = (user) =>
  hasPerm(user, "VIEW_PROCUREMENT") || hasPerm(user, "MANAGE_QUOTATIONS") || hasPerm(user, "MANAGE_SUPPLIERS");

export const SUPPLIER_CATEGORIES = [
  "IT Equipment",
  "Electrical Equipment",
  "Laboratory Equipment",
  "Furniture",
  "Office Equipment",
];

export const supplierService = {
  async registerSupplier(user, { name, email, mobileNo, whatsappNo, category, address, notes }) {
    if (!isSupplyBranch(user)) {
      throw new ApiError(403, "Only admin or supply branch can register suppliers");
    }

    if (!name || !email || !category) {
      throw new ApiError(400, "Name, email and category are required");
    }

    if (!(await supplierRepository.findCategoryByName(category))) {
      throw new ApiError(400, "Invalid supplier category");
    }

    const existing = await supplierRepository.findByEmail(email);
    if (existing) {
      throw new ApiError(409, "A supplier with this email already exists");
    }

    const supplier = await supplierRepository.createFull({
      name,
      email,
      mobileNo: mobileNo || null,
      whatsappNo: whatsappNo || null,
      category,
      address: address || null,
      notes: notes || null,
    });

    return supplier;
  },

  async listSuppliers(user, category) {
    if (category) {
      return supplierRepository.listByCategory(category);
    }
    return supplierRepository.listAll();
  },

  async getSupplier(user, supplierId) {
    const supplier = await supplierRepository.findById(supplierId);
    if (!supplier) throw new ApiError(404, "Supplier not found");
    return supplier;
  },

  async updateSupplier(user, supplierId, updateData) {
    if (!isSupplyBranch(user)) {
      throw new ApiError(403, "Only admin or supply branch can update suppliers");
    }

    const supplier = await supplierRepository.findById(supplierId);
    if (!supplier) throw new ApiError(404, "Supplier not found");

    const updated = await supplierRepository.update(supplierId, updateData);
    return updated;
  },

  async setSupplierActive(user, supplierId, isActive) {
    if (!isSupplyBranch(user)) {
      throw new ApiError(403, "Only admin or supply branch can change supplier status");
    }

    const supplier = await supplierRepository.findById(supplierId);
    if (!supplier) throw new ApiError(404, "Supplier not found");

    return supplierRepository.setActive(supplierId, !!isActive);
  },

  async deactivateSupplier(user, supplierId) {
    if (!isSupplyBranch(user)) {
      throw new ApiError(403, "Only admin or supply branch can deactivate suppliers");
    }

    const supplier = await supplierRepository.findById(supplierId);
    if (!supplier) throw new ApiError(404, "Supplier not found");

    const result = await supplierRepository.deactivate(supplierId);
    return result;
  },

  async deleteSupplier(user, supplierId) {
    if (!isSupplyBranch(user)) {
      throw new ApiError(403, "Only admin or supply branch can delete suppliers");
    }

    const supplier = await supplierRepository.findById(supplierId);
    if (!supplier) throw new ApiError(404, "Supplier not found");

    const history = await supplierRepository.countHistory(supplierId);
    if (history > 0) {
      throw new ApiError(
        400,
        `${supplier.name} is linked to ${history} procurement record${history === 1 ? "" : "s"} (jobs, quotations or orders), so it cannot be deleted. Deactivate it instead to keep those records correct.`,
      );
    }

    return supplierRepository.remove(supplierId);
  },

  async listCategories() {
    return supplierRepository.listCategories();
  },

  async createCategory(user, name) {
    if (!isSupplyBranch(user)) {
      throw new ApiError(403, "Only admin or supply branch can manage supplier categories");
    }
    const clean = String(name || "").trim();
    if (!clean) throw new ApiError(400, "Category name is required");
    if (await supplierRepository.findCategoryByName(clean)) {
      throw new ApiError(409, `"${clean}" already exists`);
    }
    return supplierRepository.createCategory(clean);
  },

  async renameCategory(user, categoryId, name) {
    if (!isSupplyBranch(user)) {
      throw new ApiError(403, "Only admin or supply branch can manage supplier categories");
    }
    const category = await supplierRepository.findCategoryById(categoryId);
    if (!category) throw new ApiError(404, "Category not found");
    const clean = String(name || "").trim();
    if (!clean) throw new ApiError(400, "Category name is required");
    if (clean === category.name) return { category, suppliersUpdated: 0, jobsUpdated: 0 };
    const other = await supplierRepository.findCategoryByName(clean);
    if (other && Number(other.id) !== Number(category.id)) {
      throw new ApiError(409, `"${clean}" already exists`);
    }
    return supplierRepository.renameCategory(category.id, category.name, clean);
  },

  async deleteCategory(user, categoryId) {
    if (!isSupplyBranch(user)) {
      throw new ApiError(403, "Only admin or supply branch can manage supplier categories");
    }
    const category = await supplierRepository.findCategoryById(categoryId);
    if (!category) throw new ApiError(404, "Category not found");
    const used = await supplierRepository.countCategoryUsage(category.name);
    const parts = [
      used.suppliers && `${used.suppliers} supplier${used.suppliers === 1 ? "" : "s"}`,
      used.jobs && `${used.jobs} procurement job${used.jobs === 1 ? "" : "s"}`,
    ].filter(Boolean);
    if (used.jobs) {
      throw new ApiError(400, `"${category.name}" is used by ${parts.join(" and ")}, so it cannot be deleted.`);
    }
    if (used.suppliers) {
      throw new ApiError(400, `"${category.name}" is used by ${parts[0]}. Move them to another category first.`);
    }
    await supplierRepository.deleteCategory(category.id);
    return { id: category.id, deleted: true };
  },
};