  import api from "./client";

  export const registerMember = (data) =>
    api.post("/tec-board/members/register", data);

  export const listMembers = () =>
    api.get("/tec-board/members");

  export const listActiveMembers = () =>
    api.get("/tec-board/members/active/list");

  export const getMember = (memberId) =>
    api.get(`/tec-board/members/${memberId}`);

  export const updateMember = (memberId, data) =>
    api.patch(`/tec-board/members/${memberId}`, data);

  export const deactivateMember = (memberId) =>
    api.delete(`/tec-board/members/${memberId}/deactivate`);

  export const sendScheduleToTecBoard = (jobId, data) =>
    api.post(`/tec-board/jobs/${jobId}/send-schedule`, data);

  export const getTecSchedule = (jobId) =>
    api.get(`/tec-board/jobs/${jobId}/schedule`);

  export const submitTecDecision = (scheduleId, data) =>
    api.post(`/tec-board/schedules/${scheduleId}/decision`, data);

  export const listPendingSchedules = () =>
    api.get("/tec-board/schedules/pending");

  export const getTecNotifications = () =>
    api.get("/tec-board/notifications/my");

  export const markTecNotificationRead = (notificationId) =>
    api.patch(`/tec-board/notifications/${notificationId}/read`);

  export const getTecUnreadCount = () =>
    api.get("/tec-board/notifications/unread-count");

  export const saveItemDecisions = (scheduleId, data) =>
    api.post(`/tec-board/schedules/${scheduleId}/item-decisions`, data);

  export const getItemDecisions = (scheduleId) =>
    api.get(`/tec-board/schedules/${scheduleId}/item-decisions`);

  export const generateCommitteeReport = (scheduleId, data) =>
     api.post(`/tec-board/schedules/${scheduleId}/committee-report/generate`, data);
  
    export const getCommitteeReport = (scheduleId) =>
      api.get(`/tec-board/schedules/${scheduleId}/committee-report`);
  
    export const downloadCommitteeReportJson = (scheduleId) =>
      api.get(`/tec-board/schedules/${scheduleId}/committee-report/download-json`, {
        responseType: "blob",
      });
      export const downloadCommitteeReport = (scheduleId) =>
    api.get(`/committee-reports/schedules/${scheduleId}/download`, {
      responseType: "blob",
    });
    export const listAllSchedules = () =>
    api.get("/tec-board/schedules/all");

  