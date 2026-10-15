import axios from "axios";
import api from "./client";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:3000/api";
const TOKEN_KEY = "supplierToken";

const read = () => {
  try { return localStorage.getItem(TOKEN_KEY); } catch { return null; }
};

export const supplierSession = {
  token: read,
  save: (token) => { try { localStorage.setItem(TOKEN_KEY, token); } catch { /* storage blocked */ } },
  clear: () => { try { localStorage.removeItem(TOKEN_KEY); } catch { /* storage blocked */ } },
};

// Separate client for the supplier portal: its own token, and an expired
// session sends the supplier back to the supplier sign-in page.
export const supplierApi = axios.create({ baseURL: API_BASE_URL, headers: { "Content-Type": "application/json" } });

supplierApi.interceptors.request.use((config) => {
  const token = supplierSession.token();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

supplierApi.interceptors.response.use(
  (res) => res,
  (error) => {
    const path = window.location.pathname;
    if (error.response?.status === 401 && path.startsWith("/supplier") && !/\/supplier\/(login|register)/.test(path)) {
      supplierSession.clear();
      window.location.href = "/supplier/login";
    }
    return Promise.reject(error);
  },
);

export const supplierPortal = {
  registrationStatus: () => supplierApi.get("/supplier-portal/registration-status"),
  register: (data) => supplierApi.post("/supplier-portal/register", data),
  login: (data) => supplierApi.post("/supplier-portal/login", data),
  me: () => supplierApi.get("/supplier-portal/me"),
  updateContact: (data) => supplierApi.put("/supplier-portal/me", data),
  changePassword: (data) => supplierApi.post("/supplier-portal/change-password", data),
  messages: () => supplierApi.get("/supplier-portal/messages"),
  messageSummary: () => supplierApi.get("/supplier-portal/messages/summary"),
  message: (id) => supplierApi.get(`/supplier-portal/messages/${id}`),
  reply: (id, formData) => supplierApi.post(`/supplier-portal/messages/${id}/replies`, formData, { headers: { "Content-Type": "multipart/form-data" } }),
  file: (fileId, download) => supplierApi.get(`/supplier-portal/message-files/${fileId}${download ? "?download=1" : ""}`, { responseType: "blob" }),
  quotations: () => supplierApi.get("/supplier-portal/quotations"),
  quotation: (jobId) => supplierApi.get(`/supplier-portal/quotations/${jobId}`),
  notifications: () => supplierApi.get("/supplier-portal/notifications"),
  readNotifications: (body) => supplierApi.post("/supplier-portal/notifications/read", body),
  submitQuotation: (jobId, formData) => supplierApi.post(`/supplier-portal/quotations/${jobId}`, formData, { headers: { "Content-Type": "multipart/form-data" } }),
  deleteQuotationDocument: (jobId, docId) => supplierApi.delete(`/supplier-portal/quotations/${jobId}/documents/${docId}`),
  quotationLetter: (jobId, download) => supplierApi.get(`/supplier-portal/quotations/${jobId}/letter${download ? "?download=1" : ""}`, { responseType: "blob" }),
  quotationFile: (docId, download) => supplierApi.get(`/supplier-portal/quotation-files/${docId}${download ? "?download=1" : ""}`, { responseType: "blob" }),
  gatePasses: () => supplierApi.get("/supplier-portal/gate-passes"),
  gatePass: (id) => supplierApi.get(`/supplier-portal/gate-passes/${id}`),
  gatePassQr: (id) => supplierApi.get(`/supplier-portal/gate-passes/${id}/qr.svg`, { responseType: "blob" }),
};

export const supplierPortalAdmin = {
  overview: () => api.get("/supplier-portal/manage"),
  setSelfRegistration: (enabled) => api.put("/supplier-portal/manage/self-registration", { enabled }),
  createLogin: (supplierId) => api.post("/supplier-portal/manage/logins", { supplier_id: supplierId }),
  resetPassword: (accountId) => api.post(`/supplier-portal/manage/logins/${accountId}/reset-password`),
  disable: (accountId) => api.post(`/supplier-portal/manage/logins/${accountId}/disable`),
  enable: (accountId) => api.post(`/supplier-portal/manage/logins/${accountId}/enable`),
  approve: (accountId, data) => api.post(`/supplier-portal/manage/registrations/${accountId}/approve`, data),
  reject: (accountId, reason) => api.post(`/supplier-portal/manage/registrations/${accountId}/reject`, { reason }),
  messages: () => api.get("/supplier-portal/manage/messages"),
  message: (id) => api.get(`/supplier-portal/manage/messages/${id}`),
  sendMessage: (formData) => api.post("/supplier-portal/manage/messages", formData, { headers: { "Content-Type": "multipart/form-data" } }),
  file: (fileId, download) => api.get(`/supplier-portal/manage/message-files/${fileId}${download ? "?download=1" : ""}`, { responseType: "blob" }),
  quotationLetter: (jobId, supplierId) => api.get(`/supplier-portal/manage/quotations/${jobId}/suppliers/${supplierId}/letter`, { responseType: "blob" }),
  suppliers: () => api.get("/suppliers"),
};

// Opens a downloaded file (blob response) in a new tab, or saves it.
export const openBlobFile = async (request, name, download) => {
  const res = await request;
  if (window.Capacitor?.isNativePlatform?.()) {
    const { openFileInApp } = await import("../pages/supplier/supplierApp");
    return openFileInApp(res.data, name);
  }
  const url = URL.createObjectURL(res.data);
  if (download) {
    const a = document.createElement("a");
    a.href = url;
    a.download = name || "file";
    document.body.appendChild(a);
    a.click();
    a.remove();
  } else {
    window.open(url, "_blank", "noopener");
  }
  setTimeout(() => URL.revokeObjectURL(url), 60000);
};

export const blobErrorMessage = async (err, fallback) => {
  const data = err?.response?.data;
  if (data instanceof Blob) {
    try { return JSON.parse(await data.text()).message || fallback; } catch { return fallback; }
  }
  return data?.message || fallback;
};
