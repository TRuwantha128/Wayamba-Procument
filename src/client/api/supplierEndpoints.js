import api from "./client";

export const listSuppliers = (category) =>
  api.get("/suppliers", { params: category ? { category } : {} });

export const getSupplier = (supplierId) =>
  api.get(`/suppliers/${supplierId}`);

export const registerSupplier = (data) =>
  api.post("/suppliers/register", data);

export const updateSupplier = (supplierId, data) =>
  api.patch(`/suppliers/${supplierId}`, data);

export const deactivateSupplier = (supplierId) =>
  api.delete(`/suppliers/${supplierId}/deactivate`);

export const reactivateSupplier = (supplierId) =>
  api.patch(`/suppliers/${supplierId}/reactivate`);

export const deleteSupplier = (supplierId) =>
  api.delete(`/suppliers/${supplierId}`);

export const listSupplierCategories = () =>
  api.get("/suppliers/categories");

export const createSupplierCategory = (name) =>
  api.post("/suppliers/categories", { name });

export const renameSupplierCategory = (categoryId, name) =>
  api.patch(`/suppliers/categories/${categoryId}`, { name });

export const deleteSupplierCategory = (categoryId) =>
  api.delete(`/suppliers/categories/${categoryId}`);
