import api from "./client";

export const generateCommitteeReport = (scheduleId) =>
  api.post(`/tec-board/schedules/${scheduleId}/committee-report/generate`);

export const getCommitteeReport = (scheduleId) =>
  api.get(`/committee-reports/schedules/${scheduleId}`);

export const downloadCommitteeReport = (scheduleId) =>
  api.get(`/committee-reports/schedules/${scheduleId}/download`, {
    responseType: "blob",
  });

export const getCommitteePending = () =>
  api.get("/committee-reports/pending");

export const getCommitteeHistory = () =>
  api.get("/committee-reports/history");

export const getCommitteeApproval = (approvalId) =>
  api.get(`/committee-reports/approvals/${approvalId}`);

export const submitCommitteeDecision = (approvalId, decision, notes) =>
  api.post(`/committee-reports/approvals/${approvalId}/decision`, { decision, notes });
