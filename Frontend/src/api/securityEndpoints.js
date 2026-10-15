import axios from "axios";
import api from "./client";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:3000/api";
const TOKEN_KEY = "securityToken";

export const securitySession = {
  token: () => { try { return localStorage.getItem(TOKEN_KEY); } catch { return null; } },
  save: (token) => { try { localStorage.setItem(TOKEN_KEY, token); } catch { /* storage blocked */ } },
  clear: () => { try { localStorage.removeItem(TOKEN_KEY); } catch { /* storage blocked */ } },
};

// Gate app client: its own token. When the duty session ends, back to sign in.
export const securityApi = axios.create({ baseURL: API_BASE_URL, headers: { "Content-Type": "application/json" } });

securityApi.interceptors.request.use((config) => {
  const token = securitySession.token();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

securityApi.interceptors.response.use(
  (res) => res,
  (error) => {
    const path = window.location.pathname;
    if (error.response?.status === 401 && path.startsWith("/security") && path !== "/security/login") {
      securitySession.clear();
      window.location.href = "/security/login";
    }
    return Promise.reject(error);
  },
);

export const securityGate = {
  login: (data) => securityApi.post("/security/login", data),
  me: () => securityApi.get("/security/me"),
  logout: () => securityApi.post("/security/logout"),
  check: (data) => securityApi.post("/security/check", data),
  enter: (passId, vehicleId) => securityApi.post(`/security/passes/${passId}/vehicles/${vehicleId}/enter`),
  exit: (passId, vehicleId) => securityApi.post(`/security/passes/${passId}/vehicles/${vehicleId}/exit`),
  history: () => securityApi.get("/security/history"),
};

export const securityAdmin = {
  accounts: () => api.get("/security/manage/accounts"),
  create: (data) => api.post("/security/manage/accounts", data),
  rename: (id, gateName) => api.put(`/security/manage/accounts/${id}`, { gate_name: gateName }),
  resetPassword: (id) => api.post(`/security/manage/accounts/${id}/reset-password`),
  disable: (id) => api.post(`/security/manage/accounts/${id}/disable`),
  enable: (id) => api.post(`/security/manage/accounts/${id}/enable`),
  activity: (accountId) => api.get("/security/manage/activity", { params: accountId ? { account_id: accountId } : {} }),
};
