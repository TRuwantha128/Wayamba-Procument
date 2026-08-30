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
  deleteFaculty:     (id)                => adminApi.delete(`/admin/faculties/${id}`),
getLocations:      ()                  => adminApi.get("/admin/locations"),
  createLocation:    (data)              => adminApi.post("/admin/locations", data),
  updateLocation:    (id, data)          => adminApi.put(`/admin/locations/${id}`, data),
  deleteLocation:    (id)                => adminApi.delete(`/admin/locations/${id}`),
  getRoles:          ()                  => adminApi.get("/admin/roles"),
  createRole:        (data)              => adminApi.post("/admin/roles", data),
  updateRole:        (id, data)          => adminApi.put(`/admin/roles/${id}`, data),
deleteRole:        (id)                => adminApi.delete(`/admin/roles/${id}`),

  getWorkflows:      ()                  => adminApi.get("/admin/workflows"),
  upsertWorkflow:    (data)              => adminApi.post("/admin/workflows", data),
  deleteWorkflow:    (id)                => adminApi.delete(`/admin/workflows/${id}`),
  getCustomWorkflows:    ()          => adminApi.get("/admin/custom-workflows"),
saveCustomWorkflow:    (data)      => adminApi.post("/admin/custom-workflows", data),
deleteCustomWorkflow:  (id)        => adminApi.delete(`/admin/custom-workflows/${id}`),

  getAllRequests:     ()                  => adminApi.get("/admin/requests"),
  getAuditLog:       (limit)             => adminApi.get(`/admin/audit-log${limit ? `?limit=${limit}` : ""}`),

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
getPublicItemTypes: ()          => api.get("/admin/item-types/public"),

getRequestNumberConfigs:    ()          => adminApi.get("/admin/request-number-configs"),
  saveRequestNumberConfig:    (data)      => adminApi.post("/admin/request-number-configs", data),
  deleteRequestNumberConfig:  (id)        => adminApi.delete(`/admin/request-number-configs/${id}`),
};
