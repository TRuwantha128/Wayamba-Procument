import api from "./client";

// Admin uses the same api client but with adminToken
const adminApi = {
  get: (url) => {
    const token = sessionStorage.getItem("adminToken");
    return api.get(url, { headers: { Authorization: `Bearer ${token}` } });
  },
  post: (url, data) => {
    const token = sessionStorage.getItem("adminToken");
    return api.post(url, data, { headers: { Authorization: `Bearer ${token}` } });
  },
  put: (url, data) => {
    const token = sessionStorage.getItem("adminToken");
    return api.put(url, data, { headers: { Authorization: `Bearer ${token}` } });
  },
  delete: (url) => {
    const token = sessionStorage.getItem("adminToken");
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
  deleteAccount:     (id)                => adminApi.delete(`/admin/accounts/${id}`),
  restoreAccount:    (id)                => adminApi.post(`/admin/accounts/${id}/restore`),
  resetPassword:     (id)                => adminApi.post(`/admin/accounts/${id}/reset-password`),

  getPasswordRequests:    ()             => adminApi.get("/admin/password-requests"),
  dismissPasswordRequest: (id)           => adminApi.put(`/admin/password-requests/${id}/dismiss`),

  getReminders:      ()                  => adminApi.get("/admin/reminders"),
  sendReminder:      (message)           => api.post("/admin/reminders", { message }, {
    headers: { Authorization: `Bearer ${sessionStorage.getItem("token")}` }
  }),
  dismissReminder:   (id)                => adminApi.put(`/admin/reminders/${id}/dismiss`),

  getFaculties:      ()                  => adminApi.get("/admin/faculties"),
  createFaculty:     (data)              => adminApi.post("/admin/faculties", data),
  updateFaculty:     (id, data)          => adminApi.put(`/admin/faculties/${id}`, data),
  deleteFaculty:     (id)                => adminApi.delete(`/admin/faculties/${id}`),
getLocations:      ()                  => adminApi.get("/admin/locations"),
  createLocation:    (data)              => adminApi.post("/admin/locations", data),
  updateLocation:    (id, data)          => adminApi.put(`/admin/locations/${id}`, data),
  deleteLocation:    (id)                => adminApi.delete(`/admin/locations/${id}`),
  getRoles:          ()                  => adminApi.get("/admin/roles"),
  createRole:        (data)              => adminApi.post("/admin/roles", data),
  updateRole:        (id, data)          => adminApi.put(`/admin/roles/${id}`, data),
deleteRole:        (id)                => adminApi.delete(`/admin/roles/${id}`),
getDeletedRoles:   ()                  => adminApi.get("/admin/roles/trash"),
restoreRole:       (id)                => adminApi.post(`/admin/roles/${id}/restore`),
permanentlyDeleteRole: (id)            => adminApi.delete(`/admin/roles/${id}/permanent`),

  getWorkflows:      ()                  => adminApi.get("/admin/workflows"),
  upsertWorkflow:    (data)              => adminApi.post("/admin/workflows", data),
  deleteWorkflow:    (id)                => adminApi.delete(`/admin/workflows/${id}`),
  getCustomWorkflows:    ()          => adminApi.get("/admin/custom-workflows"),
saveCustomWorkflow:    (data)      => adminApi.post("/admin/custom-workflows", data),
deleteCustomWorkflow:  (id)        => adminApi.delete(`/admin/custom-workflows/${id}`),

  getAllRequests:     ()                  => adminApi.get("/admin/requests"),
  getRequestDetail:  (id)                => adminApi.get(`/admin/requests/${id}`),
  getAuditLog:       (params = {})       => {
    const q = new URLSearchParams(Object.entries(typeof params === "object" ? params : { limit: params })
      .filter(([, v]) => v !== undefined && v !== null && v !== "")).toString();
    return adminApi.get(`/admin/audit-log${q ? `?${q}` : ""}`);
  },

  addDepartment:    (facultyId, data)         => adminApi.post(`/admin/faculties/${facultyId}/departments`, data),
updateDepartment: (facultyId, deptId, data) => adminApi.put(`/admin/faculties/${facultyId}/departments/${deptId}`, data),
deleteDepartment: (facultyId, deptId)       => adminApi.delete(`/admin/faculties/${facultyId}/departments/${deptId}`),

  getPublicCatalog:    ()                          => api.get("/admin/catalog/public"),
 
 
  getCategories:       ()                          => adminApi.get("/admin/catalog"),
  createCategory:      (data)                      => adminApi.post("/admin/catalog", data),
  updateCategory:      (id, data)                  => adminApi.put(`/admin/catalog/${id}`, data),
  deleteCategory:      (id)                        => adminApi.delete(`/admin/catalog/${id}`),
 
  addCategoryItem:     (categoryId, data)          => adminApi.post(`/admin/catalog/${categoryId}/items`, data),
  updateCategoryItem:  (categoryId, itemId, data)  => adminApi.put(`/admin/catalog/${categoryId}/items/${itemId}`, data),
  deleteCategoryItem:  (categoryId, itemId)        => adminApi.delete(`/admin/catalog/${categoryId}/items/${itemId}`),
 
  getItemTypeApprovers:    ()         => adminApi.get("/admin/item-type-approvers"),
createItemTypeApprover:  (data)     => adminApi.post("/admin/item-type-approvers", data),
updateItemTypeApprover:  (id, data) => adminApi.put(`/admin/item-type-approvers/${id}`, data),

getItemTypes:       ()          => adminApi.get("/admin/item-types"),
createItemType:     (data)      => adminApi.post("/admin/item-types", data),
updateItemType:     (id, data)  => adminApi.put(`/admin/item-types/${id}`, data),
deleteItemType:     (id)        => adminApi.delete(`/admin/item-types/${id}`),
getPublicItemTypes: ()          => api.get("/admin/item-types/public"),

getRequestNumberConfigs:    ()          => adminApi.get("/admin/request-number-configs"),
  saveRequestNumberConfig:    (data)      => adminApi.post("/admin/request-number-configs", data),
  deleteRequestNumberConfig:  (id)        => adminApi.delete(`/admin/request-number-configs/${id}`),

  // ── System settings ───────────────────────────────────────────
  getSettings:        ()            => adminApi.get("/admin/settings"),
  updateSetting:      (key, value)  => adminApi.put(`/admin/settings/${key}`, { value }),
  getPublicSettings:  ()            => api.get("/admin/settings/public"),

  // ── Backup & recovery ─────────────────────────────────────────
  getBackupStatus:    ()            => adminApi.get("/admin/backups"),
  requestBackup:      ()            => adminApi.post("/admin/backups/request"),
  cancelBackupRequest:(id)          => adminApi.post(`/admin/backups/request/${id}/cancel`),
  updateBackupSchedule:(data)       => adminApi.put("/admin/backups/schedule", data),

  // ── Email account & file storage ──────────────────────────────
  getMailSettings:    ()            => adminApi.get("/admin/mail-settings"),
  saveMailSettings:   (data)        => adminApi.put("/admin/mail-settings", data),
  sendTestMail:       (to)          => adminApi.post("/admin/mail-settings/test", { to }),
  getSystemInfo:      ()            => adminApi.get("/admin/system-info"),
  testStorage:        ()            => adminApi.post("/admin/system-info/test-storage"),
  getPushSettings:    ()            => adminApi.get("/admin/push-settings"),
  savePushSettings:   (data)        => adminApi.put("/admin/push-settings", data),
  testPushSettings:   ()            => adminApi.post("/admin/push-settings/test"),

  // ── First-run setup ───────────────────────────────────────────
  getSetupStatus:     ()            => api.get("/setup/status"),
  createFirstAdmin:   (data)        => api.post("/setup/admin", data),
};
