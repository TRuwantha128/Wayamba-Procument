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
