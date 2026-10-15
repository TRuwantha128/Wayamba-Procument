import { jobRepository } from "../repositories/jobRepository.js";
import { requestRepository } from "../repositories/requestRepository.js";
import { supplierRepository } from "../repositories/supplierRepository.js";
import { userRepository } from "../repositories/userRepository.js";
import { ApiError } from "../utils/apiError.js";
import { adminRepository } from "../repositories/adminRepository.js";
import {
  PROCUREMENT_METHODS,
  REQUEST_STATUS,
  USER_ROLES,
} from "../utils/constants.js";
import { notificationService } from "./notificationService.js";
import { supplierQuotationService } from "./supplierQuotationService.js";
import { removeStoredFile } from "../utils/storage.js";

const hasPerm = (user, p) => (user.permissions || []).map((x) => x.toUpperCase()).includes(p);
const isSupplyBranch = (user) =>
  hasPerm(user, "VIEW_PROCUREMENT") || hasPerm(user, "MANAGE_QUOTATIONS") || hasPerm(user, "MANAGE_SUPPLIERS");
const isSubjectClerk = (user) => hasPerm(user, "MANAGE_DELIVERY");


const roleHasAnyPermission = async (roleKey, permissions) => {
  const roles = await adminRepository.getAllRoles();
  const found = roles.find((r) => r.role_key === roleKey && r.is_active);
  const perms = Array.isArray(found?.permissions) ? found.permissions.map((p) => String(p).toUpperCase()) : [];
  return permissions.some((p) => perms.includes(p));
};

const isManageAssistant = async (roleKey) => {
  const roles = await adminRepository.getAllRoles();
  const found = roles.find((r) => r.role_key === roleKey && r.is_active);
  return Array.isArray(found?.permissions) && found.permissions.map((p) => p.toUpperCase()).includes("MANAGE_ASSISTANT");
};
export const procurementService = {
  async createSupplier(user, payload) {
    if (!isSupplyBranch(user)) {
      throw new ApiError(403, "Only supply branch can register suppliers");
    }
    return supplierRepository.create(payload);
  },

  async listJobs(user) {
    if (!isSupplyBranch(user)) {
      throw new ApiError(403, "Only supply branch can view jobs");
    }
    return jobRepository.listAll();
  },

  async listAssignedJobs(user) {
    if (!isSubjectClerk(user)) {
      throw new ApiError(403, "Only subject clerks can view assigned jobs");
    }
    return jobRepository.listByClerkId(user.id);
  },

  async listClerks(user) {
    if (!isSupplyBranch(user)) {
      throw new ApiError(403, "Only supply branch can view clerks");
    }
   return userRepository.findByPermission("MANAGE_ASSISTANT");
  },

  async listSuppliers(user, category) {
    if (!isSupplyBranch(user)) {
      throw new ApiError(403, "Only supply branch can view all suppliers");
    }
    if (category) {
      return supplierRepository.listByCategory(category);
    }
    return supplierRepository.listAll();
  },

  async createBulkJob(user, { requestIds, itemIds, procurementMethod, clerkId }) {
    if (!isSupplyBranch(user)) {
      throw new ApiError(403, "Only supply branch can create jobs");
    }

    if (!PROCUREMENT_METHODS.includes(procurementMethod)) {
      throw new ApiError(400, "Invalid procurement method");
    }

    const clerk = await userRepository.findById(clerkId);
    if (!clerk || !(await isManageAssistant(clerk.role))) {
      throw new ApiError(400, "Selected user is not a manage assistant");
    }

    let jobItems = [];
    if (Array.isArray(itemIds) && itemIds.length > 0) {
      const ids = [...new Set(itemIds.map(Number).filter((n) => Number.isInteger(n) && n > 0))];
      const found = await jobRepository.findItemsByIds(ids);
      if (found.length !== ids.length) throw new ApiError(404, "One or more items were not found");
      const taken = found.find((i) => i.in_job);
      if (taken) throw new ApiError(409, `"${taken.item_name}" is already in another job`);
      jobItems = found.map((i) => ({ requestId: Number(i.purchase_request_id), requestItemId: Number(i.id) }));
    } else if (Array.isArray(requestIds) && requestIds.length > 0) {
      for (const requestId of requestIds) {
        const free = await jobRepository.findUnassignedItems(requestId);
        jobItems.push(...free.map((i) => ({ requestId: Number(i.purchase_request_id), requestItemId: Number(i.id) })));
      }
    }
    if (jobItems.length === 0) {
      throw new ApiError(400, "At least one item must be selected");
    }

    const touchedRequestIds = [...new Set(jobItems.map((i) => i.requestId))];
    for (const requestId of touchedRequestIds) {
      const request = await requestRepository.findById(requestId);
      if (!request) {
        throw new ApiError(404, `Request ${requestId} not found`);
      }
      if (![REQUEST_STATUS.APPROVED, REQUEST_STATUS.PROCUREMENT_STARTED].includes(request.status)) {
        throw new ApiError(400, `Request ${request.request_id} is not approved`);
      }
      if (request.procurement_method === "URGENT_SQ") {
        throw new ApiError(400, `Request ${request.request_id} is on the urgent track and cannot be bundled into a job`);
      }
    }

    const job = await jobRepository.createBulkJob({
      items: jobItems,
      procurementMethod,
      clerkId,
    });

    const requesterIds = [];
    for (const requestId of touchedRequestIds) {
      const request = await requestRepository.findById(requestId);
      if (request && !requesterIds.includes(request.requester_id)) {
        requesterIds.push(request.requester_id);
      }
    }

    await notificationService.notifyUsers(requesterIds, {
      eventType: "JOB_NUMBER_GENERATED",
      entityId: job.id,
      subject: `Job number generated (${job.job_number})`,
      message: `Procurement started. Job number: ${job.job_number}.`,
    });

    return job;
  },

  async chooseMethodAndCreateJob(user, requestId, procurementMethod) {
    if (!isSupplyBranch(user)) {
      throw new ApiError(403, "Only supply branch users can choose procurement method");
    }

    if (!PROCUREMENT_METHODS.includes(procurementMethod)) {
      throw new ApiError(400, "Invalid procurement method");
    }

    const request = await requestRepository.findById(requestId);
    if (!request) {
      throw new ApiError(404, "Request not found");
    }

    if (request.status !== REQUEST_STATUS.APPROVED) {
      throw new ApiError(400, "Only approved requests can start procurement");
    }

    const free = await jobRepository.findUnassignedItems(request.id);
    if (free.length === 0) {
      throw new ApiError(409, "All items of this request are already in a job");
    }

    const job = await jobRepository.createBulkJob({
      items: free.map((i) => ({ requestId: Number(i.purchase_request_id), requestItemId: Number(i.id) })),
      procurementMethod,
      clerkId: null,
    });

    await requestRepository.updateStatus(request.id, REQUEST_STATUS.PROCUREMENT_STARTED);

    await notificationService.notifyUsers([request.requester_id], {
      eventType: "JOB_NUMBER_GENERATED",
      entityId: job.id,
      subject: `Job number generated (${job.job_number})`,
      message: `Procurement started for ${request.request_id}. Job number: ${job.job_number}.`,
    });

    return job;
  },

  async assignSubjectClerk(user, jobId, clerkId) {
    if (!isSupplyBranch(user)) {
      throw new ApiError(403, "Only supply branch users can assign clerks");
    }

    const clerk = await userRepository.findById(clerkId);
    if (!clerk || !(await roleHasAnyPermission(clerk.role, ["MANAGE_DELIVERY", "MANAGE_ASSISTANT"]))) {
      throw new ApiError(400, "Selected user cannot handle delivery jobs");
    }

    const job = await jobRepository.findById(jobId);
    if (!job) {
      throw new ApiError(404, "Job not found");
    }

    return jobRepository.assignClerk(jobId, clerkId);
  },

  async setProcurementMethod(user, jobId, procurementMethod) {
    if (!isSupplyBranch(user)) {
      throw new ApiError(403, "Only supply branch can set procurement method");
    }

    if (!PROCUREMENT_METHODS.includes(procurementMethod)) {
      throw new ApiError(400, "Invalid procurement method");
    }

    const job = await jobRepository.findById(jobId);
    if (!job) {
      throw new ApiError(404, "Job not found");
    }

    return jobRepository.setProcurementMethod(jobId, procurementMethod);
  },

  async selectSupplierCategory(user, jobId, category) {
    const job = await jobRepository.findById(jobId);
    if (!job) {
      throw new ApiError(404, "Job not found");
    }

    if (!isSubjectClerk(user) && !isSupplyBranch(user)) {
      throw new ApiError(403, "Only subject clerk or supply branch can select supplier category");
    }

    if (isSubjectClerk(user) && !isSupplyBranch(user) && Number(job.assigned_clerk_id) !== Number(user.id)) {
      throw new ApiError(403, "You are not assigned to this job");
    }

    await jobRepository.setSupplierCategory(jobId, category);
    return supplierRepository.listByCategory(category);
  },

  async selectSuppliers(user, jobId, supplierIds) {
    const job = await jobRepository.findById(jobId);
    if (!job) {
      throw new ApiError(404, "Job not found");
    }

    if (!isSubjectClerk(user) && !isSupplyBranch(user)) {
      throw new ApiError(403, "Only subject clerk or supply branch can select suppliers");
    }

    if (isSubjectClerk(user) && !isSupplyBranch(user) && Number(job.assigned_clerk_id) !== Number(user.id)) {
      throw new ApiError(403, "You are not assigned to this job");
    }

    return supplierRepository.attachSuppliers(jobId, supplierIds);
  },

  async generateQuotationLetters(user, jobId, payload, origin, letterFiles = []) {
    const discardLetters = () => letterFiles.forEach((f) => removeStoredFile(f.path));
    const job = await jobRepository.findById(jobId);
    if (!job) {
      discardLetters();
      throw new ApiError(404, "Job not found");
    }

    if (!isSubjectClerk(user) && !isSupplyBranch(user)) {
      discardLetters();
      throw new ApiError(403, "Only subject clerk or supply branch can generate quotation letters");
    }

    if (isSubjectClerk(user) && !isSupplyBranch(user) && Number(job.assigned_clerk_id) !== Number(user.id)) {
      discardLetters();
      throw new ApiError(403, "You are not assigned to this job");
    }

    const letterContent = [
      `Wayamba University of Sri Lanka`,
      `Procurement Unit`,
      `Job Number: ${job.job_number}`,
      `Submission Deadline: ${payload.submissionDeadline}`,
      `Contact: Supply Branch`,
    ].join("\n");

    const recipients = await supplierRepository.createQuotationLetters(
      jobId,
      payload.submissionDeadline,
      letterContent,
    );

    await jobRepository.setStatus(jobId, "IN_PROCUREMENT");

    await supplierQuotationService.saveLetterFiles(jobId, letterFiles, recipients).catch((err) => {
      console.error("Saving quotation letter files failed:", err.message);
      discardLetters();
    });

    supplierQuotationService
      .afterLettersSent(jobId, payload, origin)
      .catch((err) => console.error("Quotation request emails failed:", err.message));

    return { jobNumber: job.job_number, letterContent, recipients };
  },

  async getProcurementSchedule(jobId) {
    const job = await jobRepository.findById(jobId);
    if (!job) {
      throw new ApiError(404, "Job not found");
    }

    const suppliers = await supplierRepository.listSelectedForJob(job.id);

    return {
      job_number: job.job_number,
      item_name: job.item_name || "",
      winner_supplier_id: job.winner_supplier_id || null,
      suppliers: suppliers.map((s) => ({
        id: s.id,
        name: s.name,
        email: s.email,
        quotation_received: s.quotation_received,
        quoted_price: s.quoted_price,
        submission_date: s.submission_date,
        evaluation_result: s.evaluation_result,
        documents: [],
      })),
    };
  },
  async sendProcurementScheduleToTecBoard(user, jobId) {
    if (!isSubjectClerk(user) && !isSupplyBranch(user)) {
      throw new ApiError(403, "Only subject clerk or supply branch can send schedule to TEC board");
    }
 
    const job = await jobRepository.findById(jobId);
    if (!job) {
      throw new ApiError(404, "Job not found");
    }
 
    const schedule = await this.getProcurementSchedule(jobId);
    
    const allSuppliersHaveQuotes = schedule.suppliers.some(s => s.quotation_received);
    if (!allSuppliersHaveQuotes) {
      throw new ApiError(400, "At least one supplier quotation must be received before sending to TEC Board");
    }
 
    const tecSchedule = await tecBoardRepository.createSchedule(jobId, user.id);
    
    await tecBoardRepository.notifyTecMembers(tecSchedule.id);
 
    const tecMembers = await tecBoardRepository.listActiveMembers();
    const tecMemberIds = tecMembers.map(m => m.user_id);
 
    await notificationService.notifyUsers(tecMemberIds, {
      eventType: "PROCUREMENT_SCHEDULE_SENT_TO_TEC",
      entityId: job.id,
      subject: `Procurement Schedule Ready for Technical Evaluation (${job.job_number})`,
      message: `Procurement schedule for job ${job.job_number} has been finalized and sent for your technical evaluation.`,
    });
 
    await jobRepository.setStatus(jobId, "PENDING_TEC_DECISION");
 
    return {
      id: tecSchedule.id,
      jobId: job.id,
      jobNumber: job.job_number,
      schedule,
      sentAt: tecSchedule.schedule_sent_at,
      status: tecSchedule.tec_decision_status,
    };
  },
 
};