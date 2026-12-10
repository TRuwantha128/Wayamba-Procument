import api from "./client";
import { dialog } from "../utils/dialog";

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

const INLINE_TYPES = /^(application\/pdf|image\/(png|jpe?g|gif|webp|bmp))$/;

export const openQuotationDocument = async (doc) => {
  const win = window.open("", "_blank");
  try {
    const res = await api.get(`/quotation/documents/${doc.id}`, { responseType: "blob" });
    const url = URL.createObjectURL(res.data);
    if (win && INLINE_TYPES.test(res.data.type)) {
      win.location.href = url;
    } else {
      if (win) win.close();
      const a = document.createElement("a");
      a.href = url;
      a.download = doc.original_name || "document";
      document.body.appendChild(a);
      a.click();
      a.remove();
    }
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch {
    if (win) win.close();
    dialog.alert("Could not open this document. Please try again.", { title: "Document not opened", tone: "danger" });
  }
};
