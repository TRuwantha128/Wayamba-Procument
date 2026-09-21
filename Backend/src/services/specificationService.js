import { requestRepository } from "../repositories/requestRepository.js";
import { userRepository } from "../repositories/userRepository.js";
import { specificationRepository } from "../repositories/specificationRepository.js";
import { approvalRepository } from "../repositories/approvalRepository.js";
import { adminRepository } from "../repositories/adminRepository.js";
import { ApiError } from "../utils/apiError.js";
import { REQUEST_STATUS, USER_ROLES } from "../utils/constants.js";
import { notificationService } from "./notificationService.js";

const canManageSpecifications = async (role) => {
  const roles = await adminRepository.getAllRoles();
  const found = roles.find((r) => r.role_key === role && r.is_active);
  const permissions = Array.isArray(found?.permissions)
    ? found.permissions.map((p) => p.toUpperCase())
    : [];
  return permissions.includes("MANAGE_SPECIFICATIONS");
};

export const specificationService = {
  async reviewSpecification(user, requestId, payload) {
    try {
      if (!(await canManageSpecifications(user.role))) {
        throw new ApiError(
          403,
          "Only specification checking officers can review specifications",
        );
      }

      const request = await requestRepository.findById(requestId);
      if (!request) {
        throw new ApiError(404, "Request not found");
      }

      const assignedChecker = await userRepository.findById(request.specification_checker_id);
      if (!assignedChecker || assignedChecker.role !== user.role) {
        throw new ApiError(
          403,
          "You are not assigned as the specification checker for this request",
        );
      }

      if (
        ![
          REQUEST_STATUS.SPEC_REVIEW_PENDING,
          REQUEST_STATUS.SPEC_REWORK_REQUESTED,
        ].includes(request.status)
      ) {
        throw new ApiError(
          400,
          "Request is not in a specification review state",
        );
      }

      const reviewData = {
        purchaseRequestId: request.id,
        checkerId: user.id,
        reviewedSpecifications:
          payload.reviewedSpecifications ||
          payload.reviewed_specifications ||
          request.technical_specifications,
        reviewNotes:
          payload.reviewNotes || payload.notes || payload.review_notes || "",
        decision: "RETURNED_TO_REQUESTER",
      };

      await specificationRepository.createReview(reviewData);

      const updated = await requestRepository.updateStatus(
        request.id,
        REQUEST_STATUS.SPEC_RETURNED_TO_REQUESTER,
      );

      await notificationService.notifyUsers([request.requester_id], {
        eventType: "SPEC_REVIEWED",
        entityId: request.id,
        subject: `Specifications reviewed - action required (${request.request_id})`,
        message: `Your specification for ${request.request_id} has been reviewed. Please log in to confirm or request modifications.`,
      });

      return updated;
    } catch (err) {
      throw err;
    }
  },

  async submitFeedback(user, requestId, payload) {
    if (!(await canManageSpecifications(user.role))) {
      throw new ApiError(
        403,
        "Only specification checking officers can submit feedback",
      );
    }

    const request = await requestRepository.findById(requestId);
    if (!request) {
      throw new ApiError(404, "Request not found");
    }

    const assignedChecker = await userRepository.findById(request.specification_checker_id);
    if (!assignedChecker || assignedChecker.role !== user.role) {
      throw new ApiError(
        403,
        "You are not assigned as the specification checker for this request",
      );
    }

    if (
      ![
        REQUEST_STATUS.SPEC_REVIEW_PENDING,
        REQUEST_STATUS.SPEC_REWORK_REQUESTED,
      ].includes(request.status)
    ) {
      throw new ApiError(
        400,
        "Request is not in a specification review state",
      );
    }

    const feedbackData = {
      purchaseRequestId: request.id,
      checkerId: user.id,
      feedbackNotes: payload.feedback_notes || payload.feedbackNotes || "",
      requestedChanges: payload.requested_changes || payload.requestedChanges || {},
    };

    const feedback = await specificationRepository.createFeedback(feedbackData);

    const updated = await requestRepository.updateStatus(
      request.id,
      REQUEST_STATUS.SPEC_RETURNED_TO_REQUESTER,
    );

    await notificationService.notifyUsers([request.requester_id], {
      eventType: "SPEC_FEEDBACK_SUBMITTED",
      entityId: request.id,
      subject: `Specification feedback submitted - changes required (${request.request_id})`,
      message: `Feedback has been provided for ${request.request_id}. Please review the changes required and resubmit.`,
    });

    return {
      request: updated,
      feedback,
    };
  },

  async approveFeedback(user, requestId) {
    if (!(await canManageSpecifications(user.role))) {
      throw new ApiError(
        403,
        "Only specification checking officers can approve specifications",
      );
    }

    const request = await requestRepository.findById(requestId);
    if (!request) {
      throw new ApiError(404, "Request not found");
    }

    const assignedChecker = await userRepository.findById(request.specification_checker_id);
    if (!assignedChecker || assignedChecker.role !== user.role) {
      throw new ApiError(
        403,
        "You are not assigned as the specification checker for this request",
      );
    }

    if (
      ![
        REQUEST_STATUS.SPEC_REVIEW_PENDING,
        REQUEST_STATUS.SPEC_REWORK_REQUESTED,
        REQUEST_STATUS.SPEC_RETURNED_TO_REQUESTER,
      ].includes(request.status)
    ) {
      throw new ApiError(
        400,
        "Request is not in a valid state for approval",
      );
    }

    const feedback = await specificationRepository.getFeedbackByRequestId(request.id);
    if (feedback) {
      await specificationRepository.updateFeedbackStatus(feedback.id, "APPROVED");
    }

    const updated = await requestRepository.updateStatus(
      request.id,
      REQUEST_STATUS.APPROVAL_PENDING,
    );

    await approvalRepository.activateFirstApprover(request.id);

    await notificationService.notifyUsers([request.requester_id], {
      eventType: "SPEC_APPROVED",
      entityId: request.id,
      subject: `Specifications approved (${request.request_id})`,
      message: `Your specifications for ${request.request_id} have been approved. Request is moving to administrative approvals.`,
    });

    try {
      const deans = await userRepository.findByRole(USER_ROLES.DEAN);
      if (deans && deans.length > 0) {
        const deanIds = deans.map((d) => d.id);
        await notificationService.notifyUsers(deanIds, {
          eventType: "REQUEST_READY_FOR_APPROVAL",
          entityId: request.id,
          subject: `Request ready for approval (${request.request_id})`,
          message: `Request ${request.request_id} has passed specification review and is ready for your approval.`,
        });
      }
    } catch (err) {
    }

    return updated;
  },

  async requesterConfirmation(user, requestId, payload) {
    if (user.role !== USER_ROLES.REQUESTING_OFFICER) {
      throw new ApiError(
        403,
        "Only requesting officers can confirm reviewed specifications",
      );
    }

    const request = await requestRepository.findById(requestId);
    if (!request) {
      throw new ApiError(404, "Request not found");
    }

    if (request.requester_id !== user.id) {
      throw new ApiError(403, "You can only act on your own requests");
    }

    if (request.status !== REQUEST_STATUS.SPEC_RETURNED_TO_REQUESTER) {
      throw new ApiError(
        400,
        "Request is not waiting for requester confirmation",
      );
    }

    const action = payload.action;

    if (action === "ACCEPT") {
      const updated = await requestRepository.updateStatus(
        request.id,
        REQUEST_STATUS.APPROVAL_PENDING,
      );

      await approvalRepository.activateFirstApprover(request.id);

      const feedback = await specificationRepository.getFeedbackByRequestId(request.id);
      if (feedback) {
        await specificationRepository.updateFeedbackStatus(feedback.id, "ACCEPTED");
      }

      await notificationService.notifyUsers([request.requester_id], {
        eventType: "SPEC_CONFIRMED",
        entityId: request.id,
        subject: `Specification accepted (${request.request_id})`,
        message: `Request ${request.request_id} moved to administrative approvals.`,
      });

      try {
        const deans = await userRepository.findByRole(USER_ROLES.DEAN);
        if (deans && deans.length > 0) {
          const deanIds = deans.map((d) => d.id);
          await notificationService.notifyUsers(deanIds, {
            eventType: "REQUEST_READY_FOR_APPROVAL",
            entityId: request.id,
            subject: `Request ready for approval (${request.request_id})`,
            message: `Request ${request.request_id} has passed specification review and is ready for your approval.`,
          });
        }
      } catch (err) {
      }

      return updated;
    }

    if (action === "REQUEST_MODIFICATION") {
      const updated = await requestRepository.updateStatus(
        request.id,
        REQUEST_STATUS.SPEC_REWORK_REQUESTED,
      );

      await notificationService.notifyUsers(
        [request.specification_checker_id],
        {
          eventType: "SPEC_REWORK_REQUESTED",
          entityId: request.id,
          subject: `Specification rework requested (${request.request_id})`,
          message: `Requesting officer requested changes for ${request.request_id}.`,
        },
      );

      return updated;
    }

    throw new ApiError(
      400,
      "Invalid action. Use ACCEPT or REQUEST_MODIFICATION",
    );
  },

  async getFeedback(user, requestId) {
    const request = await requestRepository.findById(requestId);
    if (!request) {
      throw new ApiError(404, "Request not found");
    }

    if (
      request.requester_id !== user.id &&
      request.specification_checker_id !== user.id
    ) {
      throw new ApiError(403, "You don't have access to this request");
    }

    const feedback = await specificationRepository.getFeedbackByRequestId(requestId);
    return feedback;
  },

  async getFeedbackHistory(user, requestId) {
    const request = await requestRepository.findById(requestId);
    if (!request) {
      throw new ApiError(404, "Request not found");
    }

    if (
      request.requester_id !== user.id &&
      request.specification_checker_id !== user.id
    ) {
      throw new ApiError(403, "You don't have access to this request");
    }

    const history = await specificationRepository.getFeedbackHistory(requestId);
    return history;
  },
};