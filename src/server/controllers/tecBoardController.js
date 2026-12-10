  import { tecBoardService } from "../services/tecBoardService.js";
  import { tecEvaluationService } from "../services/tecEvaluationService.js";
  import { asyncHandler } from "../utils/asyncHandler.js";

  export const tecBoardController = {
    registerMember: asyncHandler(async (req, res) => {
      const result = await tecBoardService.registerTecMember(req.user, req.body);
      res.status(201).json(result);
    }),

    getMember: asyncHandler(async (req, res) => {
      const member = await tecBoardService.getTecMember(req.user, Number(req.params.memberId));
      res.json(member);
    }),

    listMembers: asyncHandler(async (req, res) => {
      const members = await tecBoardService.listTecMembers(req.user);
      res.json(members);
    }),

    listActiveMembers: asyncHandler(async (req, res) => {
      const members = await tecBoardService.listActiveTecMembers(req.user);
      res.json(members);
    }),

    updateMember: asyncHandler(async (req, res) => {
      const updated = await tecBoardService.updateTecMember(
        req.user,
        Number(req.params.memberId),
        req.body
      );
      res.json(updated);
    }),

    deactivateMember: asyncHandler(async (req, res) => {
      const result = await tecBoardService.deactivateTecMember(
        req.user,
        Number(req.params.memberId)
      );
      res.json(result);
    }),

    listCommitteeRoles: asyncHandler(async (req, res) => {
      res.json(await tecBoardService.listCommitteeRoles(req.user));
    }),

    listCommitteeAccounts: asyncHandler(async (req, res) => {
      res.json(await tecBoardService.listCommitteeAccounts(req.user));
    }),

    setCommitteeAccountActive: asyncHandler(async (req, res) => {
      res.json(await tecBoardService.setCommitteeAccountActive(req.user, Number(req.params.userId), !!req.body?.isActive));
    }),

    deleteCommitteeAccount: asyncHandler(async (req, res) => {
      res.json(await tecBoardService.deleteCommitteeAccount(req.user, Number(req.params.userId)));
    }),

    deleteMember: asyncHandler(async (req, res) => {
      const result = await tecBoardService.deleteTecMember(req.user, Number(req.params.memberId));
      res.json(result);
    }),

    getEvaluation: asyncHandler(async (req, res) => {
      const result = await tecEvaluationService.getEvaluation(req.user, Number(req.params.scheduleId));
      res.json(result);
    }),

    saveEvaluationDraft: asyncHandler(async (req, res) => {
      const result = await tecEvaluationService.saveDraft(req.user, Number(req.params.scheduleId), req.body);
      res.json(result);
    }),

    submitEvaluation: asyncHandler(async (req, res) => {
      const result = await tecEvaluationService.submit(req.user, Number(req.params.scheduleId), req.body);
      res.json(result);
    }),

    reopenEvaluation: asyncHandler(async (req, res) => {
      const result = await tecEvaluationService.reopen(req.user, Number(req.params.scheduleId));
      res.json(result);
    }),

    myQueue: asyncHandler(async (req, res) => {
      res.json(await tecEvaluationService.queue(req.user));
    }),

    myHistory: asyncHandler(async (req, res) => {
      res.json(await tecEvaluationService.history(req.user));
    }),

    myPendingCount: asyncHandler(async (req, res) => {
      res.json({ count: await tecEvaluationService.pendingCount(req.user) });
    }),

    downloadTecReport: asyncHandler(async (req, res) => {
      const { workbook, filename } = await tecEvaluationService.buildTecReport(
        req.user,
        Number(req.params.scheduleId)
      );
      res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
      await workbook.xlsx.write(res);
      res.end();
    }),

    getCommitteeThreshold: asyncHandler(async (req, res) => {
      res.json(await tecEvaluationService.getThreshold());
    }),

    setCommitteeThreshold: asyncHandler(async (req, res) => {
      res.json(await tecEvaluationService.setThreshold(req.user, req.body?.threshold));
    }),

    sendScheduleToTecBoard: asyncHandler(async (req, res) => {
      const result = await tecBoardService.sendScheduleToTecBoard(
        req.user,
        Number(req.params.jobId),
        req.body
      );
      res.status(201).json(result);
    }),

    getTecSchedule: asyncHandler(async (req, res) => {
      const schedule = await tecBoardService.getTecSchedule(
        req.user,
        Number(req.params.jobId)
      );
      res.json(schedule);
    }),

    submitDecision: asyncHandler(async (req, res) => {
      const result = await tecBoardService.submitTecDecision(
        req.user,
        Number(req.params.scheduleId),
        req.body
      );
      res.json(result);
    }),

    listPendingSchedules: asyncHandler(async (req, res) => {
      const schedules = await tecBoardService.listPendingSchedules(req.user);
      res.json(schedules);
    }),

    getTecNotifications: asyncHandler(async (req, res) => {
      const notifications = await tecBoardService.getTecNotifications(req.user);
      res.json(notifications);
    }),

    markNotificationAsRead: asyncHandler(async (req, res) => {
      const result = await tecBoardService.markTecNotificationAsRead(
        req.user,
        Number(req.params.notificationId)
      );
      res.json(result);
    }),

    getUnreadCount: asyncHandler(async (req, res) => {
      const count = await tecBoardService.getUnreadTecNotificationsCount(req.user);
      res.json({ unreadCount: count });
    }),

    saveItemDecisions: asyncHandler(async (req, res) => {
      const result = await tecBoardService.saveItemDecisions(
        req.user,
        Number(req.params.scheduleId),
        req.body
      );
      res.json(result);
    }),

    getItemDecisions: asyncHandler(async (req, res) => {
      const result = await tecBoardService.getItemDecisions(
        req.user,
        Number(req.params.scheduleId)
      );
      res.json(result);
    }),

    generateCommitteeReport: asyncHandler(async (req, res) => {
      const result = await tecBoardService.generateCommitteeReport(
        req.user,
        Number(req.params.scheduleId),
        req.body
      );
      res.status(201).json(result);
    }),

    getCommitteeReport: asyncHandler(async (req, res) => {
      const result = await tecBoardService.getCommitteeReport(
        req.user,
        Number(req.params.scheduleId)
      );
      res.json(result);
    }),

    downloadCommitteeReportJson: asyncHandler(async (req, res) => {
      const result = await tecBoardService.getReportAsJson(
        req.user,
        Number(req.params.scheduleId)
      );
      res.setHeader("Content-Type", "application/json");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="committee-report-${result.scheduleId}.json"`
      );
      res.json(result.data);
    }),
    listAllSchedules: asyncHandler(async (req, res) => {
    const schedules = await tecBoardService.listAllSchedules(req.user);
    res.json(schedules);
  }),
  
    listSpecializations: asyncHandler(async (req, res) => {
      const result = await tecBoardService.listSpecializations();
      res.json(result);
    }),

    createSpecialization: asyncHandler(async (req, res) => {
      const result = await tecBoardService.createSpecialization(req.user, req.body);
      res.status(201).json(result);
    }),

    updateSpecialization: asyncHandler(async (req, res) => {
      const result = await tecBoardService.updateSpecialization(req.user, Number(req.params.id), req.body);
      res.json(result);
    }),

    deleteSpecialization: asyncHandler(async (req, res) => {
      const result = await tecBoardService.deleteSpecialization(req.user, Number(req.params.id));
      res.json(result);
    }),

    listSpecializationGroups: asyncHandler(async (req, res) => {
      const result = await tecBoardService.listSpecializationGroups();
      res.json(result);
    }),

    createSpecializationGroup: asyncHandler(async (req, res) => {
      const result = await tecBoardService.createSpecializationGroup(req.user, req.body);
      res.status(201).json(result);
    }),

    renameSpecializationGroup: asyncHandler(async (req, res) => {
      const result = await tecBoardService.renameSpecializationGroup(req.user, Number(req.params.id), req.body);
      res.json(result);
    }),

    deleteSpecializationGroup: asyncHandler(async (req, res) => {
      const result = await tecBoardService.deleteSpecializationGroup(req.user, Number(req.params.id));
      res.json(result);
    }),
};