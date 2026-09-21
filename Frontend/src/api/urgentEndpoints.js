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
  saveQuotation: (requestId, fields, files) =>
    api.put(`/urgent/${requestId}/quotation`, toForm(fields, files), multipart),
  saveDelivery: (requestId, fields, files) =>
    api.put(`/urgent/${requestId}/delivery`, toForm(fields, files), multipart),
  submit: (requestId) => api.post(`/urgent/${requestId}/submit`),
  returnToRequester: (requestId, reason) => api.post(`/urgent/${requestId}/return`, { reason }),
  generatePo: (requestId, fields, files) =>
    api.post(`/urgent/${requestId}/po`, toForm(fields, files), multipart),
  complete: (requestId) => api.post(`/urgent/${requestId}/complete`),
  fileBlob: (fileId, download = false) =>
    api.get(`/urgent/files/${fileId}/download${download ? "?download=1" : ""}`, { responseType: "blob" }),
  removeFile: (fileId) => api.delete(`/urgent/files/${fileId}`),
};
