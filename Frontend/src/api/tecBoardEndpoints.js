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

  export const listCommitteeRoles = () =>
    api.get("/tec-board/committee/roles");

  export const listCommitteeAccounts = () =>
    api.get("/tec-board/committee/accounts");

  export const setCommitteeAccountActive = (userId, isActive) =>
    api.patch(`/tec-board/committee/accounts/${userId}/status`, { isActive });

  export const deleteCommitteeAccount = (userId) =>
    api.delete(`/tec-board/committee/accounts/${userId}`);

  export const deleteMember = (memberId) =>
    api.delete(`/tec-board/members/${memberId}`);

  export const listSpecializations = () =>
    api.get("/tec-board/specializations");

  export const createSpecialization = (name, groupKey) =>
    api.post("/tec-board/specializations", { name, groupKey });

  export const updateSpecialization = (id, name, groupKey) =>
    api.patch(`/tec-board/specializations/${id}`, { name, groupKey });

  export const deleteSpecialization = (id) =>
    api.delete(`/tec-board/specializations/${id}`);

  export const listSpecializationGroups = () =>
    api.get("/tec-board/specialization-groups");

  export const createSpecializationGroup = (label) =>
    api.post("/tec-board/specialization-groups", { label });

  export const renameSpecializationGroup = (id, label) =>
    api.patch(`/tec-board/specialization-groups/${id}`, { label });

  export const deleteSpecializationGroup = (id) =>
    api.delete(`/tec-board/specialization-groups/${id}`);

  export const getMyTecQueue = () =>
    api.get("/tec-board/my/queue");

  export const getMyTecHistory = () =>
    api.get("/tec-board/my/history");

  export const getMyTecPendingCount = () =>
    api.get("/tec-board/my/pending-count");

  export const getEvaluation = (scheduleId) =>
    api.get(`/tec-board/schedules/${scheduleId}/evaluation`);

  export const saveEvaluationDraft = (scheduleId, data) =>
    api.post(`/tec-board/schedules/${scheduleId}/evaluation/draft`, data);

  export const submitEvaluation = (scheduleId, data) =>
    api.post(`/tec-board/schedules/${scheduleId}/evaluation/submit`, data);

  export const reopenEvaluation = (scheduleId) =>
    api.post(`/tec-board/schedules/${scheduleId}/evaluation/reopen`);

  export const downloadTecReport = (scheduleId) =>
    api.get(`/tec-board/schedules/${scheduleId}/tec-report/download`, {
      responseType: "blob",
    });

  export const getCommitteeThreshold = () =>
    api.get("/tec-board/settings/committee-threshold");

  export const setCommitteeThreshold = (threshold) =>
    api.put("/tec-board/settings/committee-threshold", { threshold });

  