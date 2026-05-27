import api from "./client";

// Admin uses the same api client but with adminToken
const adminApi = {
  get: (url) => {
    const token = localStorage.getItem("adminToken");
    return api.get(url, { headers: { Authorization: `Bearer ${token}` } });
  },
  post: (url, data) => {
    const token = localStorage.getItem("adminToken");
    return api.post(url, data, { headers: { Authorization: `Bearer ${token}` } });
  },
  put: (url, data) => {
    const token = localStorage.getItem("adminToken");
    return api.put(url, data, { headers: { Authorization: `Bearer ${token}` } });
  },
  delete: (url) => {
    const token = localStorage.getItem("adminToken");
    return api.delete(url, { headers: { Authorization: `Bearer ${token}` } });
  },
};

export const adminEndpoints = {
  login:             (data)              => api.post("/admin/login", data),

  getStats:          ()                  => adminApi.get("/admin/stats"),
  getAccounts:       (status)            => adminApi.get(`/admin/accounts${status ? `?status=${status}` : ""}`),
  approveAccount:    (id)                => adminApi.put(`/admin/accounts/${id}/approve`),
  rejectAccount:     (id)                => adminApi.put(`/admin/accounts/${id}/reject`),
  deactivateAccount: (id)                => adminApi.put(`/admin/accounts/${id}/deactivate`),
  activateAccount:   (id)                => adminApi.put(`/admin/accounts/${id}/activate`),

  getReminders:      ()                  => adminApi.get("/admin/reminders"),
  sendReminder:      (message)           => api.post("/admin/reminders", { message }, {
    headers: { Authorization: `Bearer ${localStorage.getItem("token")}` }
  }),
  dismissReminder:   (id)                => adminApi.put(`/admin/reminders/${id}/dismiss`),

  getFaculties:      ()                  => adminApi.get("/admin/faculties"),
  createFaculty:     (data)              => adminApi.post("/admin/faculties", data),
  updateFaculty:     (id, data)          => adminApi.put(`/admin/faculties/${id}`, data),

  getRoles:          ()                  => adminApi.get("/admin/roles"),
  createRole:        (data)              => adminApi.post("/admin/roles", data),
  updateRole:        (id, data)          => adminApi.put(`/admin/roles/${id}`, data),

  getWorkflows:      ()                  => adminApi.get("/admin/workflows"),
  upsertWorkflow:    (data)              => adminApi.post("/admin/workflows", data),
  deleteWorkflow:    (id)                => adminApi.delete(`/admin/workflows/${id}`),

  getAllRequests:     ()                  => adminApi.get("/admin/requests"),
  getAuditLog:       (limit)             => adminApi.get(`/admin/audit-log${limit ? `?limit=${limit}` : ""}`),

  addDepartment:    (facultyId, data)         => adminApi.post(`/admin/faculties/${facultyId}/departments`, data),
updateDepartment: (facultyId, deptId, data) => adminApi.put(`/admin/faculties/${facultyId}/departments/${deptId}`, data),
deleteDepartment: (facultyId, deptId)       => adminApi.delete(`/admin/faculties/${facultyId}/departments/${deptId}`),

};
