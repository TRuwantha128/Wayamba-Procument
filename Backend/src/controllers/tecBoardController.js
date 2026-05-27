  import { tecBoardService } from "../services/tecBoardService.js";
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
        Number(req.params.scheduleId)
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
  };