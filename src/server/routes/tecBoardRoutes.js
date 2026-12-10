import { Router } from "../http/router.js";
import { tecBoardController } from "../controllers/tecBoardController.js";
import { authenticate } from "../middleware/auth.js";

const router = Router();

router.use(authenticate);

router.post("/members/register", tecBoardController.registerMember);
router.get("/members", tecBoardController.listMembers);
router.get("/members/active/list", tecBoardController.listActiveMembers);
router.get("/members/:memberId", tecBoardController.getMember);
router.patch("/members/:memberId", tecBoardController.updateMember);
router.delete("/members/:memberId/deactivate", tecBoardController.deactivateMember);
router.delete("/members/:memberId", tecBoardController.deleteMember);

router.get("/specialization-groups", tecBoardController.listSpecializationGroups);
router.post("/specialization-groups", tecBoardController.createSpecializationGroup);
router.patch("/specialization-groups/:id", tecBoardController.renameSpecializationGroup);
router.delete("/specialization-groups/:id", tecBoardController.deleteSpecializationGroup);
router.get("/specializations", tecBoardController.listSpecializations);
router.post("/specializations", tecBoardController.createSpecialization);
router.patch("/specializations/:id", tecBoardController.updateSpecialization);
router.delete("/specializations/:id", tecBoardController.deleteSpecialization);

router.get("/committee/roles", tecBoardController.listCommitteeRoles);
router.get("/committee/accounts", tecBoardController.listCommitteeAccounts);
router.patch("/committee/accounts/:userId/status", tecBoardController.setCommitteeAccountActive);
router.delete("/committee/accounts/:userId", tecBoardController.deleteCommitteeAccount);

router.get("/settings/committee-threshold", tecBoardController.getCommitteeThreshold);
router.put("/settings/committee-threshold", tecBoardController.setCommitteeThreshold);

router.get("/my/queue", tecBoardController.myQueue);
router.get("/my/history", tecBoardController.myHistory);
router.get("/my/pending-count", tecBoardController.myPendingCount);

router.post("/jobs/:jobId/send-schedule", tecBoardController.sendScheduleToTecBoard);
router.get("/jobs/:jobId/schedule", tecBoardController.getTecSchedule);

// Static schedule routes MUST come before /:scheduleId routes
router.get("/schedules/pending", tecBoardController.listPendingSchedules);
router.get("/schedules/all", tecBoardController.listAllSchedules);

router.get("/schedules/:scheduleId/evaluation", tecBoardController.getEvaluation);
router.post("/schedules/:scheduleId/evaluation/draft", tecBoardController.saveEvaluationDraft);
router.post("/schedules/:scheduleId/evaluation/submit", tecBoardController.submitEvaluation);
router.post("/schedules/:scheduleId/evaluation/reopen", tecBoardController.reopenEvaluation);
router.get("/schedules/:scheduleId/tec-report/download", tecBoardController.downloadTecReport);

router.post("/schedules/:scheduleId/decision", tecBoardController.submitDecision);
router.post("/schedules/:scheduleId/item-decisions", tecBoardController.saveItemDecisions);
router.get("/schedules/:scheduleId/item-decisions", tecBoardController.getItemDecisions);
router.post("/schedules/:scheduleId/committee-report/generate", tecBoardController.generateCommitteeReport);
router.get("/schedules/:scheduleId/committee-report", tecBoardController.getCommitteeReport);
router.get("/schedules/:scheduleId/committee-report/download-json", tecBoardController.downloadCommitteeReportJson);

router.get("/notifications/my", tecBoardController.getTecNotifications);
router.patch("/notifications/:notificationId/read", tecBoardController.markNotificationAsRead);
router.get("/notifications/unread-count", tecBoardController.getUnreadCount);

export default router;