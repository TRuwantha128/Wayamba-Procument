import api from "./client";

export const budgetEndpoints = {
  meta:           ()                         => api.get("/budgets/meta"),
  list:           (fundingSource, yearId)    => api.get("/budgets", { params: { funding_source: fundingSource, year_id: yearId || undefined } }),
  accounts:       (fundingSource)            => api.get("/budgets/accounts", { params: { funding_source: fundingSource } }),
  create:         (data)                     => api.post("/budgets", data),
  update:         (id, data)                 => api.put(`/budgets/${id}`, data),
  remove:         (id)                       => api.delete(`/budgets/${id}`),
  commitments:    (id)                       => api.get(`/budgets/${id}/commitments`),
  mine:           (yearId)                   => api.get("/budgets/mine", { params: { year_id: yearId || undefined } }),
  reset:          (reason)                   => api.post("/budgets/years/reset", { reason }),
  updateSettings: (data)                     => api.put("/budgets/settings", data),
  check:          (fundingSource, amount)    => api.get("/budgets/check", { params: { funding_source: fundingSource, amount } }),
  forRequest:     (requestId)                => api.get(`/budgets/request/${requestId}`),
  flags:          (ids)                      => api.get("/budgets/flags", { params: { ids: ids.join(",") } }),
};

export const formatRs = (n) =>
  `Rs. ${(Number(n) || 0).toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const downloadBudgetReport = async (format, params = {}) => {
  const res = await api.get("/budgets/report", { params: { ...params, format }, responseType: "blob" });
  const disposition = res.headers?.["content-disposition"] || "";
  const match = disposition.match(/filename="?([^"]+)"?/);
  const name = match ? match[1] : `budget-report.${format}`;
  const url = window.URL.createObjectURL(new Blob([res.data]));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => window.URL.revokeObjectURL(url), 1000);
};
