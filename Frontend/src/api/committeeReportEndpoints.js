import api from "./client";

export const generateCommitteeReport = (scheduleId) =>
  api.post(`/tec-board/schedules/${scheduleId}/committee-report/generate`);

export const getCommitteeReport = (scheduleId) =>
  api.get(`/committee-reports/schedules/${scheduleId}`);

export const downloadCommitteeReportJson = (scheduleId) =>
  api.get(`/committee-reports/schedules/${scheduleId}/download-json`, {
    responseType: "blob",
  });
