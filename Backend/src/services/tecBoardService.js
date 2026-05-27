import { tecBoardRepository } from "../repositories/tecBoardRepository.js";
import { jobRepository } from "../repositories/jobRepository.js";
import { userRepository } from "../repositories/userRepository.js";
import { ApiError } from "../utils/apiError.js";
import { USER_ROLES } from "../utils/constants.js";
import { notificationService } from "./notificationService.js";
import { committeeReportService } from "../services/committeeReportService.js";


export const tecBoardService = {
async registerTecMember(user, { userId, specialization, designation, department, memberType }) {
    if (user.role !== USER_ROLES.ADMIN && user.role !== USER_ROLES.SUPPLY_BRANCH) {
      throw new ApiError(403, "Only admin or supply branch can register TEC members");
    }

    const targetUser = await userRepository.findById(userId);
    if (!targetUser) {
      throw new ApiError(404, "User not found");
    }

    const existing = await tecBoardRepository.findMemberByUserId(userId);
    if (existing) {
      throw new ApiError(409, "User is already a TEC board member");
    }

    const member = await tecBoardRepository.createMember(
  userId,
  specialization,
  designation,
  department,
  memberType || "TEC_BOARD"
);

    await notificationService.notifyUsers([userId], {
      eventType: "TEC_MEMBER_REGISTERED",
      subject: "You have been registered as TEC Board Member",
      message: `You have been registered as a TEC Board member with specialization: ${specialization}.`,
    });

    return {
      id: member.id,
      userId: member.user_id,
      userName: targetUser.full_name,
      userEmail: targetUser.email,
      specialization: member.specialization,
      designation: member.designation,
      department: member.department,
      isActive: member.is_active,
      createdAt: member.created_at,
    };
  },

  async getTecMember(user, memberId) {
    const member = await tecBoardRepository.findMemberById(memberId);
    if (!member) {
      throw new ApiError(404, "TEC member not found");
    }

    const userData = await userRepository.findById(member.user_id);
    return {
      id: member.id,
      userId: member.user_id,
      userName: userData.full_name,
      userEmail: userData.email,
      specialization: member.specialization,
      designation: member.designation,
      department: member.department,
      isActive: member.is_active,
      createdAt: member.created_at,
      updatedAt: member.updated_at,
    };
  },

  async listTecMembers(user) {
    const members = await tecBoardRepository.listAllMembers();
    return members.map((m) => ({
  id: m.id,
  userId: m.user_id,
  userName: m.full_name,
  userEmail: m.email,
  specialization: m.specialization,
  designation: m.designation,
  department: m.department,
  memberType: m.member_type,
  isActive: m.is_active,
  createdAt: m.created_at,
}));
  },

  async listActiveTecMembers(user) {
    const members = await tecBoardRepository.listActiveMembers();
    return members.map((m) => ({
      id: m.id,
      userId: m.user_id,
      userName: m.full_name,
      userEmail: m.email,
      specialization: m.specialization,
      designation: m.designation,
      department: m.department,
    }));
  },

  async updateTecMember(user, memberId, updateData) {
    if (user.role !== USER_ROLES.ADMIN && user.role !== USER_ROLES.SUPPLY_BRANCH) {
      throw new ApiError(403, "Only admin or supply branch can update TEC members");
    }

    const member = await tecBoardRepository.findMemberById(memberId);
    if (!member) {
      throw new ApiError(404, "TEC member not found");
    }

    const updated = await tecBoardRepository.updateMember(memberId, updateData);
    const userData = await userRepository.findById(member.user_id);

    return {
      id: updated.id,
      userId: updated.user_id,
      userName: userData.full_name,
      specialization: updated.specialization,
      designation: updated.designation,
      department: updated.department,
      isActive: updated.is_active,
      updatedAt: updated.updated_at,
    };
  },

  async deactivateTecMember(user, memberId) {
    if (user.role !== USER_ROLES.ADMIN && user.role !== USER_ROLES.SUPPLY_BRANCH) {
      throw new ApiError(403, "Only admin or supply branch can deactivate TEC members");
    }

    const member = await tecBoardRepository.findMemberById(memberId);
    if (!member) {
      throw new ApiError(404, "TEC member not found");
    }

    const deactivated = await tecBoardRepository.deactivateMember(memberId);
    return {
      id: deactivated.id,
      userId: deactivated.user_id,
      isActive: deactivated.is_active,
    };
  },

  async sendScheduleToTecBoard(user, jobId, payload) {
    if (![USER_ROLES.SUBJECT_CLERK, USER_ROLES.SUPPLY_BRANCH].includes(user.role)) {
      throw new ApiError(403, "Only subject clerk or supply branch can send schedule to TEC board");
    }

    const job = await jobRepository.findById(jobId);
    if (!job) {
      throw new ApiError(404, "Job not found");
    }

    const existing = await tecBoardRepository.findScheduleByJobId(jobId);
    if (existing) {
      throw new ApiError(409, "Schedule already sent to TEC Board for this job");
    }

    const schedule = await tecBoardRepository.createSchedule(jobId, user.id);

    const tecMembers = await tecBoardRepository.notifyTecMembers(schedule.id);

    const requesterIds = tecMembers.map((m) => m.user_id);

    await notificationService.notifyUsers(requesterIds, {
      eventType: "TEC_SCHEDULE_RECEIVED",
      subject: `New procurement schedule for evaluation (Job: ${job.job_number})`,
      message: `A procurement schedule for job ${job.job_number} has been received for your technical evaluation. Please review and provide your decision.`,
    });

    return {
      id: schedule.id,
      jobId: schedule.job_id,
      jobNumber: job.job_number,
      sentBy: user.full_name,
      sentAt: schedule.schedule_sent_at,
      status: schedule.tec_decision_status,
      createdAt: schedule.created_at,
    };
  },

  async getTecSchedule(user, jobId) {
    const schedule = await tecBoardRepository.findScheduleByJobId(jobId);
    if (!schedule) {
      throw new ApiError(404, "TEC schedule not found for this job");
    }

    return {
      id: schedule.id,
      jobId: schedule.job_id,
      sentBy: schedule.sent_by_name,
      sentAt: schedule.schedule_sent_at,
      status: schedule.tec_decision_status,
      notes: schedule.tec_decision_notes,
      decidedAt: schedule.decided_at,
      decidedBy: schedule.decided_by_name,
      createdAt: schedule.created_at,
      updatedAt: schedule.updated_at,
    };
  },

  async submitTecDecision(user, scheduleId, { status, notes }) {
    const member = await tecBoardRepository.findMemberByUserId(user.id);
    if (!member) {
      throw new ApiError(403, "Only TEC board members can submit decisions");
    }

    const schedule = await tecBoardRepository.findScheduleById(scheduleId);
    if (!schedule) {
      throw new ApiError(404, "TEC schedule not found");
    }

    const validStatuses = ["APPROVED", "REJECTED", "CLARIFICATION_REQUESTED"];
    if (!validStatuses.includes(status)) {
      throw new ApiError(400, "Invalid decision status");
    }

    const updated = await tecBoardRepository.updateScheduleStatus(
      scheduleId,
      status,
      notes,
      user.id
    );

    const job = await jobRepository.findById(schedule.job_id);

    const messageMap = {
      APPROVED: `Your procurement schedule (Job ${job.job_number}) has been APPROVED by TEC Board.`,
      REJECTED: `Your procurement schedule (Job ${job.job_number}) has been REJECTED by TEC Board.`,
      CLARIFICATION_REQUESTED: `TEC Board requires clarification for procurement schedule (Job ${job.job_number}).`,
    };

    await notificationService.notifyUsers([schedule.schedule_sent_by], {
      eventType: "TEC_DECISION_MADE",
      subject: `TEC Board Decision: ${status}`,
      message: messageMap[status],
    });

    return {
      id: updated.id,
      jobId: updated.job_id,
      status: updated.tec_decision_status,
      notes: updated.tec_decision_notes,
      decidedBy: user.full_name,
      decidedAt: updated.decided_at,
    };
  },

  async listPendingSchedules(user) {
    const schedules = await tecBoardRepository.listPendingSchedules();
    return schedules.map((s) => ({
      id: s.id,
      jobId: s.job_id,
      jobNumber: s.job_number,
      procurementMethod: s.procurement_method,
      sentAt: s.schedule_sent_at,
      sentBy: s.sent_by_name,
      requesterName: s.requester_name,
      requesterEmail: s.requester_email,
    }));
  },

  async getTecNotifications(user) {
    const member = await tecBoardRepository.findMemberByUserId(user.id);
    if (!member) {
      throw new ApiError(403, "Only TEC board members can view their notifications");
    }

    const notifications = await tecBoardRepository.getTecNotifications(member.id);
    return notifications.map((n) => ({
      id: n.id,
      scheduleId: n.tec_schedule_id,
      jobId: n.job_id,
      jobNumber: n.job_number,
      sentBy: n.sent_by,
      sentAt: n.schedule_sent_at,
      status: n.tec_decision_status,
      isRead: n.is_read,
      createdAt: n.created_at,
    }));
  },

  async markTecNotificationAsRead(user, notificationId) {
    const member = await tecBoardRepository.findMemberByUserId(user.id);
    if (!member) {
      throw new ApiError(403, "Only TEC board members can mark notifications");
    }

    const result = await tecBoardRepository.markNotificationAsRead(notificationId);
    if (!result) {
      throw new ApiError(404, "Notification not found");
    }

    return { id: result.id, isRead: result.is_read };
  },

  async getUnreadTecNotificationsCount(user) {
    const member = await tecBoardRepository.findMemberByUserId(user.id);
    if (!member) {
      return 0;
    }

    const count = await tecBoardRepository.getUnreadNotificationsCount(member.id);
    return count;
  },

  async saveItemDecisions(user, scheduleId, { decisions }) {
    const member = await tecBoardRepository.findMemberByUserId(user.id);
    if (!member) throw new ApiError(403, "Only TEC board members can enter item decisions");

    const schedule = await tecBoardRepository.findScheduleById(scheduleId);
    if (!schedule) throw new ApiError(404, "TEC schedule not found");

    const results = [];
    for (const d of decisions) {
      const saved = await tecBoardRepository.saveItemDecision(
        scheduleId, d.purchaseRequestId, d.supplierId, d.decision, d.remarks || null
      );
      results.push(saved);
    }
    return results;
  },

  async getItemDecisions(user, scheduleId) {
    const schedule = await tecBoardRepository.findScheduleById(scheduleId);
    if (!schedule) throw new ApiError(404, "TEC schedule not found");

    const decisions = await tecBoardRepository.getItemDecisionsBySchedule(scheduleId);
    return decisions.map((d) => ({
      id: d.id,
      purchaseRequestId: d.purchase_request_id,
      itemName: d.item_name,
      supplierId: d.supplier_id,
      supplierName: d.supplier_name,
      decision: d.decision,
      remarks: d.remarks,
    }));
  },
  async generateCommitteeReport(user, scheduleId) {
     return await committeeReportService.generateCommitteeReport(user, scheduleId);
   },
 
   async getCommitteeReport(user, scheduleId) {
     return await committeeReportService.getCommitteeReport(user, scheduleId);
   },
   async getReportAsJson(user, scheduleId) {
  return await committeeReportService.getReportAsJson(user, scheduleId);
},
async listAllSchedules(user) {
  const schedules = await tecBoardRepository.listAllSchedules();
  return schedules.map((s) => ({
    id: s.id,
    jobId: s.job_id,
    jobNumber: s.job_number,
    procurementMethod: s.procurement_method,
    sentAt: s.schedule_sent_at,
    sentBy: s.sent_by_name,
    requesterName: s.requester_name,
    requesterEmail: s.requester_email,
    status: s.tec_decision_status,
  }));
},
};