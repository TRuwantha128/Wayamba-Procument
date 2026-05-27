import { Router } from "express";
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

router.post("/jobs/:jobId/send-schedule", tecBoardController.sendScheduleToTecBoard);
router.get("/jobs/:jobId/schedule", tecBoardController.getTecSchedule);

// Static schedule routes MUST come before /:scheduleId routes
router.get("/schedules/pending", tecBoardController.listPendingSchedules);
router.get("/schedules/all", tecBoardController.listAllSchedules);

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