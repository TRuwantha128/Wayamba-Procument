import api from "./client";

const multipart = { headers: { "Content-Type": "multipart/form-data" } };

const toForm = (fields = {}, files = []) => {
  const fd = new FormData();
  Object.entries(fields).forEach(([k, v]) => {
    if (v !== undefined && v !== null) fd.append(k, v);
  });
  files.forEach((f) => fd.append("files", f));
  return fd;
};

export const urgentEndpoints = {
  get: (requestId) => api.get(`/urgent/${requestId}`),
  queue: () => api.get("/urgent/queue"),
  assigned: () => api.get("/urgent/assigned"),
  clerks: () => api.get("/procurement/clerks"),
  saveQuotation: (requestId, fields, files) =>
    api.put(`/urgent/${requestId}/quotation`, toForm(fields, files), multipart),
  saveDelivery: (requestId, fields, files) =>
    api.put(`/urgent/${requestId}/delivery`, toForm(fields, files), multipart),
  confirmReceipt: (requestId) => api.post(`/urgent/${requestId}/confirm-receipt`),
  submit: (requestId) => api.post(`/urgent/${requestId}/submit`),
  assignClerk: (requestId, clerkId) => api.post(`/urgent/${requestId}/assign`, { clerk_id: clerkId || null }),
  returnToRequester: (requestId, reason) => api.post(`/urgent/${requestId}/return`, { reason }),
  generatePo: (requestId, fields, files) =>
    api.post(`/urgent/${requestId}/po`, toForm(fields, files), multipart),
  complete: (requestId) => api.post(`/urgent/${requestId}/complete`),
  fileBlob: (fileId, download = false) =>
    api.get(`/urgent/files/${fileId}/download${download ? "?download=1" : ""}`, { responseType: "blob" }),
  removeFile: (fileId) => api.delete(`/urgent/files/${fileId}`),
  registerSupplier: (requestId, data) => api.post(`/urgent/${requestId}/suppliers`, data),
  poBlob: (requestId) => api.get(`/urgent/${requestId}/po/download`, { responseType: "blob" }),
  voucherBlob: (voucherId) =>
    api.get(`/committee-reports/payment-vouchers/${voucherId}/download`, { responseType: "blob" }),
  voucherDraftUrl: (requestId) => `/urgent/${requestId}/voucher-draft`,
  voucherSubmitUrl: (requestId) => `/urgent/${requestId}/voucher`,
};
