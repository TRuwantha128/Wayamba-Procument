import { approvalRepository } from "../repositories/approvalRepository.js";
import { requestRepository } from "../repositories/requestRepository.js";
import { userRepository } from "../repositories/userRepository.js";
import { ApiError } from "../utils/apiError.js";
import { APPROVER_ROLES, REQUEST_STATUS, USER_ROLES } from "../utils/constants.js";
import { notificationService } from "./notificationService.js";

const ROLE_HIERARCHY = ["REGISTRAR", "BURSAR", "VICE_CHANCELLOR"];

const notifyUrgentApproved = (request) =>
  notificationService.notifyUsers([request.requester_id], {
    eventType: "REQUEST_APPROVED_FINAL",
    entityId: request.id,
    subject: `Urgent request approved (${request.request_id})`,
    message: `Request ${request.request_id} is approved. Contact the supplier, record the quotation and delivery, then send it to Supply Branch from the request page.`,
  });

export const approvalService = {
  async selectApprovers(user, requestId, payload) {
    if (!user.permissions?.includes("MPP_VERIFICATION_CHECKS")) {
  throw new ApiError(403, "You do not have permission to route approvers");
}

    const request = await requestRepository.findById(requestId);
    if (!request) {
      throw new ApiError(404, "Request not found");
    }

    if (request.status !== REQUEST_STATUS.APPROVAL_PENDING) {
      throw new ApiError(400, "Request is not in approval pending state");
    }

    const selectedApproverIds = payload.selectedApproverIds || [];
    const notes = payload.notes || "";

    await approvalRepository.selectApprovers(request.id, selectedApproverIds, notes);

    await approvalRepository.decide({
      purchaseRequestId: request.id,
      approverId: user.id,
      decision: "APPROVED",
      comments: notes || "Approved by Dean",
    });

    let nextApprovers = [];
    let newStatus = selectedApproverIds.length === 0
      ? REQUEST_STATUS.APPROVED
      : REQUEST_STATUS.APPROVAL_PENDING;

    if (selectedApproverIds.length > 0) {
      const selectedUsers = await userRepository.findByIds(selectedApproverIds);

      const roleOrder = ROLE_HIERARCHY.filter((role) =>
        selectedUsers.some((u) => u.role === role)
      );

      await approvalRepository.ensureApprovalSlots(request.id, selectedUsers);

      const orderedUserIds = roleOrder.flatMap((role) =>
        selectedUsers.filter((u) => u.role === role).map((u) => u.id)
      );

      nextApprovers = await approvalRepository.activateApprovers(
        request.id,
        orderedUserIds,
        roleOrder,
      );
      newStatus = REQUEST_STATUS.APPROVAL_PENDING;
    }

    await requestRepository.updateStatus(request.id, newStatus);

    if (nextApprovers.length > 0) {
      const notifyIds = [request.requester_id, ...nextApprovers.map(a => a.approver_id)];
      await notificationService.notifyUsers(notifyIds, {
        eventType: "REQUEST_ROUTED_TO_APPROVERS",
        entityId: request.id,
        subject: `Request routed for approval (${request.request_id})`,
        message: `Request ${request.request_id} has been routed to next approver(s).`,
      });
    } else if (request.procurement_method === "URGENT_SQ") {
      await notifyUrgentApproved(request);
    } else {
      const supplyUsers = await userRepository.findByPermissions(["VIEW_PROCUREMENT", "MANAGE_QUOTATIONS", "MANAGE_SUPPLIERS"]);
      const notifyIds = [request.requester_id, ...supplyUsers.map(u => u.id)];
      await notificationService.notifyUsers(notifyIds, {
        eventType: "REQUEST_APPROVED_FINAL",
        entityId: request.id,
        subject: `Request approved for procurement (${request.request_id})`,
        message: `Request ${request.request_id} has been approved and sent to Supply Department.`,
      });
    }

    return {
      request,
      selectedApprovers: nextApprovers,
      message: selectedApproverIds.length === 0
        ? "No approvers selected. Request will go directly to Supply Department."
        : `${selectedApproverIds.length} approver(s) selected.`,
    };
  },

  async decide(user, requestId, payload) {
    

    const request = await requestRepository.findById(requestId);
    if (!request) {
      throw new ApiError(404, "Request not found");
    }

    if (
      ![
        REQUEST_STATUS.APPROVAL_PENDING,
        REQUEST_STATUS.CLARIFICATION_REQUESTED,
      ].includes(request.status)
    ) {
      throw new ApiError(400, `Request is not in approval state. Current status: ${request.status}`);
    }

    const decision = payload.decision;

    if (!["APPROVED", "REJECTED", "CLARIFICATION_REQUESTED"].includes(decision)) {
      throw new ApiError(400, "Invalid decision");
    }

    const rejectionReason = payload.notes?.trim() || payload.comments?.trim();

    if (decision === "REJECTED" && !rejectionReason) {
      throw new ApiError(400, "Rejection reason is required");
    }

    const updatedApproval = await approvalRepository.decide({
      purchaseRequestId: request.id,
      approverId: user.id,
      decision,
      comments: rejectionReason || payload.notes || payload.comments,
    });

    if (!updatedApproval) {
      throw new ApiError(404, "Approval slot not found for this approver");
    }

    let nextStatus = REQUEST_STATUS.APPROVAL_PENDING;
    let nextApprover = null;

    if (decision === "REJECTED") {
      nextStatus = REQUEST_STATUS.REJECTED;
    } else if (decision === "CLARIFICATION_REQUESTED") {
      nextStatus = REQUEST_STATUS.CLARIFICATION_REQUESTED;
    } else if (decision === "APPROVED") {
      nextApprover = await approvalRepository.activateNextApprover(request.id);

      if (!nextApprover) {
        nextStatus = REQUEST_STATUS.APPROVED;
      } else {
        nextStatus = REQUEST_STATUS.APPROVAL_PENDING;
      }
    }

    const updatedRequest = await requestRepository.updateStatus(
      request.id,
      nextStatus,
    );

    if (nextStatus === REQUEST_STATUS.APPROVED && request.procurement_method === "URGENT_SQ") {
      await notifyUrgentApproved(request);
    } else if (nextStatus === REQUEST_STATUS.APPROVED) {
      const supplyUsers = await userRepository.findByPermissions(["VIEW_PROCUREMENT", "MANAGE_QUOTATIONS", "MANAGE_SUPPLIERS"]);
      const notifyIds = [request.requester_id, ...supplyUsers.map(u => u.id)];

      await notificationService.notifyUsers(notifyIds, {
        eventType: "REQUEST_APPROVED_FINAL",
        entityId: request.id,
        subject: `Request fully approved (${request.request_id})`,
        message: `Request ${request.request_id} has been fully approved and sent to Supply Department.`,
      });
    } else if (nextStatus === REQUEST_STATUS.REJECTED) {
      const allApprovals = await approvalRepository.listByRequest(request.id);

      const previousApproverIds = allApprovals
        .filter(a => a.decision === "APPROVED")
        .map(a => a.approver_id);

      const approverName = user.full_name || user.name || user.email || "An approver";

      await notificationService.notifyUsers([request.requester_id], {
        eventType: "REQUEST_REJECTED",
        entityId: request.id,
        subject: `Your purchase request was rejected (${request.request_id})`,
        message: `Your purchase request ${request.request_id} has been rejected by ${approverName}. Reason: ${rejectionReason}`,
      });

      if (previousApproverIds.length > 0) {
        await notificationService.notifyUsers(previousApproverIds, {
          eventType: "REQUEST_REJECTED",
          entityId: request.id,
          subject: `Purchase request rejected after your approval (${request.request_id})`,
          message: `Request ${request.request_id} that you previously approved has been rejected by ${approverName}. Reason: ${rejectionReason}`,
        });
      }
    } else if (nextApprover) {
      const notifyIds = [request.requester_id, nextApprover.approver_id];

      await notificationService.notifyUsers(notifyIds, {
        eventType: "APPROVAL_ROUTED",
        entityId: request.id,
        subject: `Request routed for approval (${request.request_id})`,
        message: `Request ${request.request_id} is now awaiting approval from ${nextApprover.full_name}.`,
      });
    } else {
      await notificationService.notifyUsers([request.requester_id], {
        eventType: "APPROVAL_UPDATED",
        entityId: request.id,
        subject: `Approval decision recorded (${request.request_id})`,
        message: `Approval decision recorded for ${request.request_id}. Current status: ${nextStatus}.`,
      });
    }

    return {
      request: updatedRequest,
      approval: updatedApproval,
      nextApprover,
    };
  },

  async myPending(userId) {
    return approvalRepository.listPendingByApprover(userId);
  },

  async getRejectionReason(requestId) {
    const request = await requestRepository.findById(requestId);
    if (!request) throw new ApiError(404, "Request not found");
    return approvalRepository.getRejectionReason(request.id);
  },
  async decideTypeApproval(user, requestId, payload) {
  const request = await requestRepository.findById(requestId);
  if (!request) throw new ApiError(404, "Request not found");

  await approvalRepository.decideTypeApproval({
    purchaseRequestId: request.id,
    approverId: user.id,
    itemType: payload.itemType,
    decision: payload.decision,
    comments: payload.comments || payload.notes || null,
  });

  const complete = await approvalRepository.checkAllTypeApprovalsComplete(request.id);

  if (complete.allApproved) {
    await requestRepository.updateStatus(request.id, REQUEST_STATUS.APPROVAL_PENDING);
    await approvalRepository.activateFirstApprover(request.id);
  } else if (complete.rejectedCount > 0) {
    await requestRepository.updateStatus(request.id, REQUEST_STATUS.SPEC_REWORK_REQUESTED);
  }

  return { success: true };
},
async myHistory(userId) {
  const { specificationRepository } = await import("../repositories/specificationRepository.js");
  const [approvalHistory, specHistory] = await Promise.all([
    approvalRepository.listHistoryByApprover(userId),
    specificationRepository.listHistoryByChecker(userId),
  ]);

  const normalizedApprovals = approvalHistory.map((r) => ({
    source_type: "APPROVAL",
    record_id: r.approval_id,
    decision: r.decision,
    comments: r.comments,
    decided_at: r.decided_at,
    request_id_num: r.request_id_num,
    request_id: r.request_id,
    item_name: r.item_name,
    department: r.department,
    estimated_cost: r.estimated_cost,
    procurement_method: r.procurement_method,
    items: r.items,
  }));

  const combined = [...normalizedApprovals, ...specHistory];
  combined.sort((a, b) => new Date(b.decided_at || 0) - new Date(a.decided_at || 0));
  return combined;
},
};