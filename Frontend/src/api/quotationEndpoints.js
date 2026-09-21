import api from "./client";

export const getQuotationSchedule = (jobId) =>
  api.get(`/procurement/jobs/${jobId}/schedule`);

export const saveSupplierQuotation = (jobId, supplierId, formData) =>
  api.post(`/procurement/jobs/${jobId}/suppliers/${supplierId}/quotation`, formData, {
    headers: { "Content-Type": "multipart/form-data" },
  });

export const addQuotationWinner = (jobId, supplierId) =>
  api.post(`/procurement/jobs/${jobId}/add-winner`, { supplierId });

export const removeQuotationWinner = (jobId, supplierId) =>
  api.delete(`/procurement/jobs/${jobId}/winners/${supplierId}`);

export const downloadQuotationExcel = (jobId) =>
  api.get(`/procurement/jobs/${jobId}/schedule/excel`, { responseType: "blob" });

export const getQuotationDocumentUrl = (docId) =>
  `${api.defaults.baseURL}/quotation/documents/${docId}`;

export const getSupplierDocuments = (jobId, supplierId) =>
  api.get(`/quotation/jobs/${jobId}/suppliers/${supplierId}/documents`);

export const deleteQuotationDocument = (jobId, docId) =>
  api.delete(`/procurement/jobs/${jobId}/documents/${docId}`);
