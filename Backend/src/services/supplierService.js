import { supplierRepository } from "../repositories/supplierRepository.js";
import { ApiError } from "../utils/apiError.js";
import { USER_ROLES } from "../utils/constants.js";

const SUPPLIER_CATEGORIES = [
  "IT Equipment",
  "Electrical Equipment",
  "Laboratory Equipment",
  "Furniture",
  "Office Equipment",
];

export const supplierService = {
  async registerSupplier(user, { name, email, mobileNo, whatsappNo, category, address, notes }) {
    if (user.role !== USER_ROLES.ADMIN && user.role !== USER_ROLES.SUPPLY_BRANCH) {
      throw new ApiError(403, "Only admin or supply branch can register suppliers");
    }

    if (!name || !email || !category) {
      throw new ApiError(400, "Name, email and category are required");
    }

    if (!SUPPLIER_CATEGORIES.includes(category)) {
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
    if (user.role !== USER_ROLES.ADMIN && user.role !== USER_ROLES.SUPPLY_BRANCH) {
      throw new ApiError(403, "Only admin or supply branch can update suppliers");
    }

    const supplier = await supplierRepository.findById(supplierId);
    if (!supplier) throw new ApiError(404, "Supplier not found");

    const updated = await supplierRepository.update(supplierId, updateData);
    return updated;
  },

  async deactivateSupplier(user, supplierId) {
    if (user.role !== USER_ROLES.ADMIN && user.role !== USER_ROLES.SUPPLY_BRANCH) {
      throw new ApiError(403, "Only admin or supply branch can deactivate suppliers");
    }

    const supplier = await supplierRepository.findById(supplierId);
    if (!supplier) throw new ApiError(404, "Supplier not found");

    const result = await supplierRepository.deactivate(supplierId);
    return result;
  },
};