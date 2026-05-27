import { requestRepository } from "../repositories/requestRepository.js";
import { userRepository } from "../repositories/userRepository.js";
import { approvalRepository } from "../repositories/approvalRepository.js";
import { ApiError } from "../utils/apiError.js";
import { buildRequestNumber, buildICTDirectorRequestNumber, buildRegistrarRequestNumber, buildVCRequestNumber } from "../utils/jobNumber.js";
import {
  APPROVER_ROLES,
  REQUEST_STATUS,
  USER_ROLES,
  FACULTIES,
  DEPARTMENTS_BY_FACULTY,
} from "../utils/constants.js";
import { notificationService } from "./notificationService.js";

const ROLE_HIERARCHY = ["REGISTRAR", "BURSAR", "VICE_CHANCELLOR"];

const ICT_DIRECTOR_ROLES = [
  USER_ROLES.DIRECTOR_ICT_KULIYAPITIYA,
  USER_ROLES.DIRECTOR_ICT_MAKANDURA,
];

const SUBMITTER_ROLES = [
  USER_ROLES.REQUESTING_OFFICER,
  USER_ROLES.DIRECTOR_ICT_KULIYAPITIYA,
  USER_ROLES.DIRECTOR_ICT_MAKANDURA,
  USER_ROLES.DEAN,
  USER_ROLES.REGISTRAR,
  USER_ROLES.VICE_CHANCELLOR,
];

export const requestService = {
  async submitRequest(user, payload) {
    const isICTDirector = ICT_DIRECTOR_ROLES.includes(user.role);
    const isDean = user.role === USER_ROLES.DEAN;
    const isRegistrar = user.role === USER_ROLES.REGISTRAR;
    const isVC = user.role === USER_ROLES.VICE_CHANCELLOR;

    if (!SUBMITTER_ROLES.includes(user.role)) {
      throw new ApiError(403, "Your role is not authorized to submit requests");
    }

    const rawItems = Array.isArray(payload.items) && payload.items.length > 0
      ? payload.items : [];

    if (rawItems.length === 0) {
      throw new ApiError(400, "At least one item is required");
    }

    const normalizedItems = rawItems.map((item, index) => {
      const rawItemType = String(item.item_type || item.itemType || "").trim().toUpperCase();
      if (!rawItemType || !["IT", "NON_IT"].includes(rawItemType)) {
        throw new ApiError(400, `Invalid item type for item #${index + 1}. Use "IT" or "NON_IT"`);
      }
      return {
        itemName: item.item_name || item.itemName || "",
        itemDescription: item.item_description || item.itemDescription || null,
        technicalSpecifications: item.technical_specifications || item.technicalSpecifications || "",
        itemType: rawItemType,
        quantity: parseInt(item.quantity, 10) || 1,
        estimatedCost: parseFloat(item.estimated_cost || item.estimatedCost) || 0,
      };
    });

    let facultyCode = payload.faculty || user.faculty;

    if (isICTDirector) {
      const premises = user.role === USER_ROLES.DIRECTOR_ICT_KULIYAPITIYA
        ? "KULIYAPITIYA"
        : "MAKANDURA";
      const premiseFaculties = Object.entries(FACULTIES)
        .filter(([, f]) => f.premises === premises)
        .map(([code]) => code);
      facultyCode = premiseFaculties[0];
    } else if (isDean) {
      if (!facultyCode) {
        throw new ApiError(400, "Faculty is required for Dean requests");
      }
      if (!FACULTIES[facultyCode]) {
        throw new ApiError(400, "Valid faculty is required");
      }
    } else if (isRegistrar || isVC) {
      if (!facultyCode || !FACULTIES[facultyCode]) {
        facultyCode = Object.keys(FACULTIES)[0];
      }
    }

    if (!facultyCode || !FACULTIES[facultyCode]) {
      throw new ApiError(400, "Valid faculty is required");
    }

    const facultyInfo = FACULTIES[facultyCode];
    const ictDirectorRole = facultyInfo.ictDirectorRole;

    let checkers = [];
    if (!isICTDirector && !isDean && !isRegistrar && !isVC) {
      checkers = await userRepository.findByRole(ictDirectorRole);
      if (!checkers.length) {
        checkers = await userRepository.findByRole(USER_ROLES.MAINTENANCE_ENGINEER);
      }
      if (!checkers.length) {
        checkers = await userRepository.findByRole(USER_ROLES.SPECIFICATION_CHECKER);
      }
      if (!checkers.length) {
        throw new ApiError(400, `No available specification checker for ${facultyInfo.name}`);
      }
    }

    let approvers = [];
    let finalStatus = REQUEST_STATUS.APPROVED;

    if (!isICTDirector && !isDean && !isRegistrar && !isVC) {
      let facultyDeans = await userRepository.findByRoleAndFaculty(USER_ROLES.DEAN, facultyCode);
      if (!facultyDeans.length) {
        facultyDeans = await userRepository.findByRole(USER_ROLES.DEAN);
      }
      approvers = [...facultyDeans];
    } else if (isVC) {
      approvers = [];
      finalStatus = REQUEST_STATUS.APPROVED;
    } else if (isRegistrar) {
      const selectedApproverRoles = payload.approver_roles || [];
      const roleToUserRole = {
        bursar: USER_ROLES.BURSAR,
        vice_chancellor: USER_ROLES.VICE_CHANCELLOR,
      };
      for (const key of selectedApproverRoles) {
        const role = roleToUserRole[key];
        if (role) {
          const users = await userRepository.findByRole(role);
          approvers.push(...users);
        }
      }
      finalStatus = approvers.length > 0
        ? REQUEST_STATUS.APPROVAL_PENDING
        : REQUEST_STATUS.APPROVED;
    } else if (isDean) {
      const selectedApproverRoles = payload.approver_roles || [];
      const roleToUserRole = {
        registrar: USER_ROLES.REGISTRAR,
        bursar: USER_ROLES.BURSAR,
        vice_chancellor: USER_ROLES.VICE_CHANCELLOR,
      };
      for (const key of selectedApproverRoles) {
        const role = roleToUserRole[key];
        if (role) {
          const users = await userRepository.findByRole(role);
          approvers.push(...users);
        }
      }
      finalStatus = approvers.length > 0
        ? REQUEST_STATUS.APPROVAL_PENDING
        : REQUEST_STATUS.APPROVED;
    } else if (isICTDirector) {
      const selectedApproverRoles = payload.approver_roles || [];
      const roleToUserRole = {
        registrar: USER_ROLES.REGISTRAR,
        bursar: USER_ROLES.BURSAR,
        vice_chancellor: USER_ROLES.VICE_CHANCELLOR,
      };
      for (const key of selectedApproverRoles) {
        const role = roleToUserRole[key];
        if (role) {
          const users = await userRepository.findByRole(role);
          approvers.push(...users);
        }
      }
      finalStatus = approvers.length > 0
        ? REQUEST_STATUS.APPROVAL_PENDING
        : REQUEST_STATUS.APPROVED;
    }

    const departmentCode = (isICTDirector || isDean || isRegistrar || isVC) ? "ICT" : (payload.department || "GEN");

    const transformedPayload = {
      requesterId: user.id,
      items: normalizedItems,
      fundingSource: payload.funding_source || payload.fundingSource,
      justification: payload.justification || "",
      faculty: facultyCode,
      department: departmentCode,
      requiredDate: payload.required_date || payload.requiredDate,
      attachments: payload.attachments || [],
      status: "SUBMITTED",
    };

    const created = await requestRepository.create(transformedPayload);

    await requestRepository.createItems(created.id, normalizedItems);

    const createdDate = new Date(created.created_at);
    const year = createdDate.getFullYear();

    let requestNumber;
    if (isICTDirector) {
      const premises = user.role === USER_ROLES.DIRECTOR_ICT_KULIYAPITIYA
        ? "KULIYAPITIYA"
        : "MAKANDURA";
      requestNumber = buildICTDirectorRequestNumber({ year, premises, serial: created.id, date: createdDate });
    } else if (isVC) {
      requestNumber = buildVCRequestNumber({ serial: created.id, date: createdDate });
    } else if (isRegistrar) {
      requestNumber = buildRegistrarRequestNumber({ serial: created.id, date: createdDate });
    } else if (isDean) {
      const ymd = `${String(year).slice(-2)}${String(createdDate.getMonth() + 1).padStart(2, '0')}${String(createdDate.getDate()).padStart(2, '0')}`;
      const serial = String(created.id).padStart(3, '0');
      requestNumber = `${ymd}-${facultyCode}-DEAN-${serial}`;
    } else {
      requestNumber = buildRequestNumber({ year, facultyCode, departmentCode, serial: created.id, date: createdDate });
    }

    const saved = await requestRepository.updateRequestId(created.id, requestNumber);

    let assigned;
    if (isICTDirector || isDean || isRegistrar || isVC) {
      assigned = await requestRepository.updateRequestFields(saved.id, {
        fundingSource: saved.funding_source,
        department: saved.department,
        requiredDate: saved.required_date,
        justification: saved.justification,
        status: finalStatus,
      });
    } else {
      assigned = await requestRepository.assignSpecificationChecker(
        saved.id,
        checkers[0].id,
        REQUEST_STATUS.SPEC_REVIEW_PENDING,
      );
    }

    if (approvers.length > 0) {
      const roleOrder = ROLE_HIERARCHY.filter((role) =>
        approvers.some((a) => a.role === role)
      );

      await approvalRepository.ensureApprovalSlots(assigned.id, approvers);

      const orderedApproverIds = roleOrder.flatMap((role) =>
        approvers.filter((a) => a.role === role).map((a) => a.id)
      );

      await approvalRepository.activateApprovers(assigned.id, orderedApproverIds, roleOrder);
    }

    let notifyIds;
    if (isICTDirector || isDean || isRegistrar || isVC) {
      if (approvers.length > 0) {
        notifyIds = [user.id, ...approvers.map((a) => a.id)];
      } else {
        const supplyUsers = await userRepository.findByRole(USER_ROLES.SUPPLY_BRANCH);
        notifyIds = [user.id, ...supplyUsers.map((u) => u.id)];
      }
    } else {
      notifyIds = [user.id, assigned.specification_checker_id, ...approvers.map((a) => a.id)];
    }

    await notificationService.notifyUsers(notifyIds, {
      eventType: "REQUEST_SUBMITTED",
      subject: `Purchase request submitted (${assigned.request_id})`,
      message: `Request ${assigned.request_id} submitted with ${normalizedItems.length} item(s).`,
    });

    return assigned;
  },

  // ... rest unchanged
  async modifyRequest(user, requestId, payload) {
    if (user.role !== USER_ROLES.REQUESTING_OFFICER) {
      throw new ApiError(403, "Only requesting officers can modify requests");
    }

    const request = await requestRepository.findById(requestId);
    if (!request) throw new ApiError(404, "Request not found");
    if (request.requester_id !== user.id) throw new ApiError(403, "You can only modify your own requests");

    const modifiableStatuses = [
      REQUEST_STATUS.SPEC_RETURNED_TO_REQUESTER,
      REQUEST_STATUS.CLARIFICATION_REQUESTED,
    ];
    if (!modifiableStatuses.includes(request.status)) {
      throw new ApiError(400, "Request can only be modified when returned by Director ICT or clarification is requested");
    }

    const rawItems = Array.isArray(payload.items) && payload.items.length > 0 ? payload.items : [];
    if (rawItems.length === 0) throw new ApiError(400, "At least one item is required");

    const normalizedItems = rawItems.map((item, index) => {
      const rawItemType = String(item.item_type || item.itemType || "").trim().toUpperCase();
      if (!rawItemType || !["IT", "NON_IT"].includes(rawItemType)) {
        throw new ApiError(400, `Invalid item type for item #${index + 1}`);
      }
      return {
        itemName: item.item_name || item.itemName || "",
        itemDescription: item.item_description || item.itemDescription || null,
        technicalSpecifications: item.technical_specifications || item.technicalSpecifications || "",
        itemType: rawItemType,
        quantity: parseInt(item.quantity, 10) || 1,
        estimatedCost: parseFloat(item.estimated_cost || item.estimatedCost) || 0,
      };
    });

    await requestRepository.deleteItemsByRequestId(request.id);
    await requestRepository.createItems(request.id, normalizedItems);

    const newStatus = request.status === REQUEST_STATUS.CLARIFICATION_REQUESTED
      ? REQUEST_STATUS.APPROVAL_PENDING
      : REQUEST_STATUS.SPEC_REVIEW_PENDING;

    const updated = await requestRepository.updateRequestFields(request.id, {
      fundingSource: payload.funding_source || payload.fundingSource,
      department: payload.department,
      requiredDate: payload.required_date || payload.requiredDate,
      justification: payload.justification,
      status: newStatus,
    });

    if (request.status === REQUEST_STATUS.CLARIFICATION_REQUESTED) {
      await approvalRepository.resetClarificationDecision(request.id);

      const deanUsers = await userRepository.findByRole(USER_ROLES.DEAN);
      const notifyIds = [request.requester_id, ...deanUsers.map((u) => u.id)];

      await notificationService.notifyUsers(notifyIds, {
        eventType: "CLARIFICATION_SUBMITTED",
        subject: `Clarification submitted (${request.request_id})`,
        message: `Requester has submitted clarification for request ${request.request_id}. Please review and continue approval.`,
      });
    } else {
      await notificationService.notifyUsers([request.specification_checker_id], {
        eventType: "REQUEST_RESUBMITTED",
        subject: `Request resubmitted for review (${request.request_id})`,
        message: `Requester has updated and resubmitted request ${request.request_id}.`,
      });
    }

    return updated;
  },

  async myRequests(userId) {
    return requestRepository.listByRequesterId(userId);
  },

  async checkerAssignedRequests(checkerId) {
    return requestRepository.listAssignedForSpecificationChecker(checkerId);
  },

  async getRequest(requestId) {
    const request = await requestRepository.findById(requestId);
    if (!request) throw new ApiError(404, "Request not found");
    return request;
  },

  async approvedRequestsWithoutJobs() {
    return requestRepository.listApprovedWithoutJobs();
  },
};