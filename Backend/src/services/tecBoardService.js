import { tecBoardRepository } from "../repositories/tecBoardRepository.js";
import { jobRepository } from "../repositories/jobRepository.js";
import { userRepository } from "../repositories/userRepository.js";
import { adminRepository } from "../repositories/adminRepository.js";
import { ApiError } from "../utils/apiError.js";
import { USER_ROLES } from "../utils/constants.js";
import { notificationService } from "./notificationService.js";
import { committeeReportService } from "../services/committeeReportService.js";
import { authService } from "./authService.js";
import { tecEvaluationService } from "./tecEvaluationService.js";
import { tecEvaluationRepository } from "../repositories/tecEvaluationRepository.js";

const hasPermission = async (user, permKey) => {
  if (user.is_admin) return true;
  const roles = await adminRepository.getAllRoles();
  const found = roles.find((r) => r.role_key === user.role && r.is_active);
  const permissions = Array.isArray(found?.permissions)
    ? found.permissions.map((p) => p.toUpperCase())
    : [];
  return permissions.includes(permKey.toUpperCase());
};

export const tecBoardService = {
  async registerTecMember(user, { fullName, email, password, specialization, designation, department, memberType, roleKey }) {
  if (!(await hasPermission(user, "MANAGE_TEC_BOARD"))) {
    throw new ApiError(403, "You don't have permission to register TEC members");
  }

  const newUser = await authService.registerTecOrCommitteeMember(user, {
    fullName, email, password, memberType: memberType || "TEC_BOARD", roleKey,
  });

  const member = await tecBoardRepository.createMember(
    newUser.id, specialization, designation, department, memberType || "TEC_BOARD"
  );

  await notificationService.notifyUsers([newUser.id], {
    eventType: "TEC_MEMBER_REGISTERED",
    subject: "You have been registered as TEC Board Member",
    message: `You have been registered as a TEC Board member with specialization: ${specialization}.`,
  });

  return {
    id: member.id,
    userId: member.user_id,
    userName: newUser.full_name,
    userEmail: newUser.email,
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

  async listCommitteeRoles(user) {
    if (!(await hasPermission(user, "MANAGE_TEC_BOARD"))) {
      throw new ApiError(403, "You don't have permission to view committee roles");
    }
    const roles = await tecBoardRepository.listCommitteeRoles();
    return roles.map((r) => ({
      value: r.role_key,
      label: r.display_name,
      description: r.description,
      memberType: /MAJOR/i.test(r.role_key) || /major/i.test(r.display_name || "") ? "MAJOR_COMMITTEE" : "MINOR_COMMITTEE",
    }));
  },

  async listCommitteeAccounts(user) {
    if (!(await hasPermission(user, "MANAGE_TEC_BOARD"))) {
      throw new ApiError(403, "You don't have permission to view committee members");
    }
    const rows = await tecBoardRepository.listCommitteeAccounts();
    return rows.map((r) => ({
      id: r.user_id,
      memberId: r.member_id,
      userId: r.user_id,
      userName: r.full_name,
      userEmail: r.email,
      accountStatus: r.account_status,
      role: r.role,
      roleLabel: r.role_label,
      memberType: r.member_type || (/MAJOR/i.test(r.role) ? "MAJOR_COMMITTEE" : "MINOR_COMMITTEE"),
      specialization: r.specialization,
      designation: r.designation,
      department: r.department,
      registeredBySupplyBranch: !!r.member_id,
      isActive: r.account_status === "active" && (r.member_id ? r.member_active : true),
    }));
  },

  async setCommitteeAccountActive(user, userId, isActive) {
    if (!(await hasPermission(user, "MANAGE_TEC_BOARD"))) {
      throw new ApiError(403, "You don't have permission to manage committee members");
    }
    const account = await tecBoardRepository.findCommitteeAccount(userId);
    if (!account) throw new ApiError(404, "Committee member not found");
    if (Number(userId) === Number(user.id)) {
      throw new ApiError(400, "You cannot change your own account");
    }
    if (account.account_status === "pending") {
      throw new ApiError(400, "This account is still waiting for administrator approval");
    }
    await tecBoardRepository.setUserActive(userId, isActive);
    if (account.member_id) {
      await tecBoardRepository.updateMember(account.member_id, { isActive });
    }
    return { userId: Number(userId), isActive };
  },

  async deleteCommitteeAccount(user, userId) {
    if (!(await hasPermission(user, "MANAGE_TEC_BOARD"))) {
      throw new ApiError(403, "You don't have permission to delete committee members");
    }
    if (Number(userId) === Number(user.id)) {
      throw new ApiError(400, "You cannot delete your own account");
    }
    const account = await tecBoardRepository.findCommitteeAccount(userId);
    if (!account) throw new ApiError(404, "Committee member not found");
    if (account.member_id) {
      await tecBoardRepository.softDeleteMember(account.member_id);
    } else {
      await userRepository.softDelete(userId);
    }
    return { userId: Number(userId), deleted: true };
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
      isActive: m.is_active && m.status === "active",
      accountStatus: m.status,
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
    if (!(await hasPermission(user, "MANAGE_TEC_BOARD"))) {
      throw new ApiError(403, "You don't have permission to update TEC members");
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
    if (!(await hasPermission(user, "MANAGE_TEC_BOARD"))) {
      throw new ApiError(403, "You don't have permission to deactivate TEC members");
    }

    const member = await tecBoardRepository.findMemberById(memberId);
    if (!member) {
      throw new ApiError(404, "TEC member not found");
    }

    const deactivated = await tecBoardRepository.deactivateMember(memberId);
    await tecEvaluationService.reevaluateOpenSchedules(user);
    return {
      id: deactivated.id,
      userId: deactivated.user_id,
      isActive: deactivated.is_active,
    };
  },

  async deleteTecMember(user, memberId) {
    if (!(await hasPermission(user, "MANAGE_TEC_BOARD"))) {
      throw new ApiError(403, "You don't have permission to delete members");
    }
    const member = await tecBoardRepository.findMemberById(memberId);
    if (!member) {
      throw new ApiError(404, "Member not found");
    }
    if (Number(member.user_id) === Number(user.id)) {
      throw new ApiError(400, "You cannot delete your own account");
    }
    const deleted = await tecBoardRepository.softDeleteMember(memberId);
    await tecEvaluationService.reevaluateOpenSchedules(user);
    return { id: deleted.id, deleted: true };
  },

  async sendScheduleToTecBoard(user, jobId, payload) {
    const job = await jobRepository.findById(jobId);
    if (!job) {
      throw new ApiError(404, "Job not found");
    }

    const isAssignedClerk = job.assigned_clerk_id === user.id;
    const allowed =
      isAssignedClerk ||
      (await hasPermission(user, "MANAGE_QUOTATIONS")) ||
      (await hasPermission(user, "MANAGE_TEC_BOARD"));
    if (!allowed) {
      throw new ApiError(403, "You don't have permission to send schedules to TEC board");
    }

    const eligible = await tecEvaluationRepository.listEligibleMembers();
    if (eligible.length === 0) {
      throw new ApiError(400, "There are no active TEC Board members. Register or activate TEC members first.");
    }

    const existing = await tecBoardRepository.findScheduleByJobId(jobId);
    let schedule;
    let resubmitted = false;
    if (existing) {
      if (!["RETURNED", "REJECTED", "CLARIFICATION_REQUESTED"].includes(existing.tec_decision_status)) {
        throw new ApiError(409, "Schedule already sent to TEC Board for this job");
      }
      schedule = await tecEvaluationService.startRound(existing, user);
      resubmitted = true;
    } else {
      schedule = await tecBoardRepository.createSchedule(jobId, user.id);
      await tecEvaluationService.seedMembers(schedule.id, schedule.round || 1);
    }

    const tecMembers = await tecBoardRepository.notifyTecMembers(schedule.id);

    const requesterIds = tecMembers.map((m) => m.user_id);

    await notificationService.notifyUsers(requesterIds, {
      eventType: "TEC_SCHEDULE_RECEIVED",
      entityId: job.id,
      subject: resubmitted
        ? `Procurement schedule resubmitted for evaluation (Job: ${job.job_number}, round ${schedule.round})`
        : `New procurement schedule for evaluation (Job: ${job.job_number})`,
      message: resubmitted
        ? `The procurement schedule for job ${job.job_number} was updated and resubmitted. Please evaluate it again.`
        : `A procurement schedule for job ${job.job_number} has been received for your technical evaluation. Please review and provide your decision.`,
    });

    return {
      id: schedule.id,
      jobId: schedule.job_id,
      jobNumber: job.job_number,
      sentBy: user.full_name,
      sentAt: schedule.schedule_sent_at,
      status: schedule.tec_decision_status,
      round: schedule.round || 1,
      createdAt: schedule.created_at,
    };
  },

  async getTecSchedule(user, jobId) {
    const schedule = await tecBoardRepository.findScheduleByJobId(jobId);
    if (!schedule) {
      throw new ApiError(404, "TEC schedule not found for this job");
    }

    const full = await tecEvaluationRepository.getScheduleWithJob(schedule.id);
    await tecEvaluationService.ensureMembers(full);
    const panel = await tecEvaluationRepository.getScheduleMembers(schedule.id, full.round || 1);
    const eligiblePanel = panel.filter((m) => m.eligible);
    const memberDecisions = eligiblePanel.map((m) => ({
      tec_member_id: m.tec_member_id,
      user_id: m.user_id,
      full_name: m.full_name,
      decision: m.state === "SUBMITTED" ? "SUBMITTED" : null,
      notes: m.state === "SUBMITTED" ? m.remarks : null,
      decided_at: m.submitted_at,
    }));
    const activeMemberCount = eligiblePanel.length;
    let outcome = full.outcome;
    if (typeof outcome === "string") {
      try { outcome = JSON.parse(outcome); } catch { outcome = null; }
    }

    const committeeReport = await tecEvaluationRepository
      .getLatestCommitteeReport(schedule.id)
      .catch(() => null);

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
      round: full.round || 1,
      outcome: outcome || null,
      committee: committeeReport
        ? {
            reportId: committeeReport.id,
            type: committeeReport.committee_type || null,
            status: committeeReport.status || "PENDING",
            decision: committeeReport.decision || null,
            generatedAt: committeeReport.generated_at,
          }
        : null,
      memberDecisions: memberDecisions.map((d) => ({
  memberId: d.tec_member_id,
  userId: d.user_id,
  name: d.full_name,
  decision: d.decision,
  notes: d.notes,
  decidedAt: d.decided_at,
})),
      activeMemberCount,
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

    await tecBoardRepository.upsertMemberDecision(scheduleId, member.id, status, notes);

    const activeCount = await tecBoardRepository.countActiveMembers();
    const allDecisions = await tecBoardRepository.getMemberDecisionsBySchedule(scheduleId);

    let overallStatus = "PENDING";
    const job = await jobRepository.findById(schedule.job_id);

    if (allDecisions.some((d) => d.decision === "REJECTED")) {
      overallStatus = "REJECTED";
    } else if (allDecisions.some((d) => d.decision === "CLARIFICATION_REQUESTED")) {
      overallStatus = "CLARIFICATION_REQUESTED";
    } else if (allDecisions.length >= activeCount && allDecisions.every((d) => d.decision === "APPROVED")) {
      overallStatus = "APPROVED";
    }

    let updated = schedule;
    if (overallStatus !== "PENDING") {
      updated = await tecBoardRepository.updateScheduleStatus(scheduleId, overallStatus, notes, user.id);

      const messageMap = {
        APPROVED: `Your procurement schedule (Job ${job.job_number}) has been APPROVED by TEC Board.`,
        REJECTED: `Your procurement schedule (Job ${job.job_number}) has been REJECTED by TEC Board.`,
        CLARIFICATION_REQUESTED: `TEC Board requires clarification for procurement schedule (Job ${job.job_number}).`,
      };
      await notificationService.notifyUsers([schedule.schedule_sent_by], {
        eventType: "TEC_DECISION_MADE",
        entityId: schedule.job_id,
        subject: `TEC Board Decision: ${overallStatus}`,
        message: messageMap[overallStatus],
      });
    }

    return {
      id: updated.id,
      jobId: updated.job_id,
      status: overallStatus,
      notes: updated.tec_decision_notes,
      decidedBy: user.full_name,
      decidedAt: updated.decided_at,
      memberDecisions: allDecisions,
      activeMemberCount: activeCount,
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
      if (!d.requestItemId) throw new ApiError(400, "Each decision must reference an item");
      const saved = await tecBoardRepository.saveItemDecision(
        scheduleId, d.requestItemId, d.supplierId, d.decision, d.remarks || null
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
      requestItemId: d.request_item_id,
      itemName: d.item_name,
      supplierId: d.supplier_id,
      supplierName: d.supplier_name,
      decision: d.decision,
      remarks: d.remarks,
    }));
  },

  async generateCommitteeReport(user, scheduleId, body = {}) {
    return await committeeReportService.generateCommitteeReport(user, scheduleId, body);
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

  async listSpecializations() {
    return tecBoardRepository.listSpecializations();
  },

  async createSpecialization(user, { name, groupKey }) {
    if (!(await hasPermission(user, "MANAGE_TEC_BOARD"))) {
      throw new ApiError(403, "You don't have permission to manage specializations");
    }
    const clean = String(name || "").trim();
    if (!clean) throw new ApiError(400, "Specialization name is required");
    if (await tecBoardRepository.findSpecializationByName(clean)) {
      throw new ApiError(409, `"${clean}" already exists`);
    }
    const key = String(groupKey || "other").trim();
    const group = key && key !== "other" ? await tecBoardRepository.findSpecializationGroupByKey(key) : null;
    return tecBoardRepository.createSpecialization(clean, group ? group.group_key : "other");
  },

  async updateSpecialization(user, id, { name, groupKey }) {
    if (!(await hasPermission(user, "MANAGE_TEC_BOARD"))) {
      throw new ApiError(403, "You don't have permission to manage specializations");
    }
    const current = await tecBoardRepository.findSpecializationById(id);
    if (!current) throw new ApiError(404, "Specialization not found");
    const clean = String(name || "").trim();
    if (!clean) throw new ApiError(400, "Specialization name is required");
    const other = await tecBoardRepository.findSpecializationByName(clean);
    if (other && Number(other.id) !== Number(current.id)) {
      throw new ApiError(409, `"${clean}" already exists`);
    }
    const key = String(groupKey || current.group_key || "other").trim();
    const found = key && key !== "other" ? await tecBoardRepository.findSpecializationGroupByKey(key) : null;
    return tecBoardRepository.updateSpecialization(current.id, current.name, clean, found ? found.group_key : "other");
  },

  async deleteSpecialization(user, id) {
    if (!(await hasPermission(user, "MANAGE_TEC_BOARD"))) {
      throw new ApiError(403, "You don't have permission to manage specializations");
    }
    const current = await tecBoardRepository.findSpecializationById(id);
    if (!current) throw new ApiError(404, "Specialization not found");
    const used = await tecBoardRepository.countSpecializationMembers(current.name);
    if (used > 0) {
      throw new ApiError(400, `"${current.name}" is used by ${used} member${used === 1 ? "" : "s"}. Change their specialization first.`);
    }
    await tecBoardRepository.deleteSpecialization(current.id);
    return { id: current.id, deleted: true };
  },

  async listSpecializationGroups() {
    return tecBoardRepository.listSpecializationGroups();
  },

  async createSpecializationGroup(user, { label }) {
    if (!(await hasPermission(user, "MANAGE_TEC_BOARD"))) {
      throw new ApiError(403, "You don't have permission to manage specializations");
    }
    const clean = String(label || "").trim();
    if (!clean) throw new ApiError(400, "Group name is required");
    if (clean.toLowerCase() === "other" || (await tecBoardRepository.findSpecializationGroupByLabel(clean))) {
      throw new ApiError(409, `"${clean}" already exists`);
    }
    const base = clean.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 30) || "group";
    let key = base === "other" ? "group" : base;
    let n = 2;
    while (await tecBoardRepository.findSpecializationGroupByKey(key)) key = `${base}_${n++}`;
    const tones = ["blue", "amber", "teal", "red", "violet", "green"];
    const existing = await tecBoardRepository.listSpecializationGroups();
    return tecBoardRepository.createSpecializationGroup(key, clean, tones[existing.length % tones.length]);
  },

  async renameSpecializationGroup(user, id, { label }) {
    if (!(await hasPermission(user, "MANAGE_TEC_BOARD"))) {
      throw new ApiError(403, "You don't have permission to manage specializations");
    }
    const group = await tecBoardRepository.findSpecializationGroupById(id);
    if (!group) throw new ApiError(404, "Group not found");
    const clean = String(label || "").trim();
    if (!clean) throw new ApiError(400, "Group name is required");
    const other = await tecBoardRepository.findSpecializationGroupByLabel(clean);
    if (clean.toLowerCase() === "other" || (other && Number(other.id) !== Number(group.id))) {
      throw new ApiError(409, `"${clean}" already exists`);
    }
    return tecBoardRepository.renameSpecializationGroup(group.id, clean);
  },

  async deleteSpecializationGroup(user, id) {
    if (!(await hasPermission(user, "MANAGE_TEC_BOARD"))) {
      throw new ApiError(403, "You don't have permission to manage specializations");
    }
    const group = await tecBoardRepository.findSpecializationGroupById(id);
    if (!group) throw new ApiError(404, "Group not found");
    const count = await tecBoardRepository.countSpecializationsInGroup(group.group_key);
    if (count > 0) {
      throw new ApiError(400, `"${group.label}" still has ${count} specialization${count === 1 ? "" : "s"}. Move or delete them first.`);
    }
    await tecBoardRepository.deleteSpecializationGroup(group.id);
    return { id: group.id, deleted: true };
  },
};