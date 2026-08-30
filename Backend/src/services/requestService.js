import { requestRepository }  from "../repositories/requestRepository.js";
import { userRepository }     from "../repositories/userRepository.js";
import { approvalRepository } from "../repositories/approvalRepository.js";
import { ApiError }           from "../utils/apiError.js";
import { adminRepository } from "../repositories/adminRepository.js";
import { query } from "../config/db.js";

import { buildRequestNumber } from "../utils/jobNumber.js";
import {
  APPROVER_ROLES,
  REQUEST_STATUS,
  USER_ROLES,
  FACULTIES,
} from "../utils/constants.js";
import { notificationService } from "./notificationService.js";


const ROLE_HIERARCHY = ["REGISTRAR", "BURSAR", "VICE_CHANCELLOR"];

const ICT_DIRECTOR_ROLES = [
  USER_ROLES.DIRECTOR_ICT_KULIYAPITIYA,
  USER_ROLES.DIRECTOR_ICT_MAKANDURA,
];

const PRIVILEGED_ROLES = [
  USER_ROLES.DIRECTOR_ICT_KULIYAPITIYA,
  USER_ROLES.DIRECTOR_ICT_MAKANDURA,
  USER_ROLES.DEAN,
  USER_ROLES.REGISTRAR,
  USER_ROLES.VICE_CHANCELLOR,
];

const getItemTypeApproverRole = async (itemType) => {
  const { rows } = await query(
    `SELECT approver_role FROM item_type_approvers
     WHERE item_type = $1 AND is_active = TRUE LIMIT 1`,
    [itemType]
  );
  return rows[0]?.approver_role || null;
};

// Any active role granted MANAGE_SPECIFICATIONS permission is eligible to
// be picked as an IT checker, not just the fixed legacy role list.
const findUsersWithSpecPermission = async () => {
  const roles = await adminRepository.getAllRoles();
  const eligibleRoles = roles.filter((r) => {
    const perms = Array.isArray(r.permissions) ? r.permissions.map((p) => p.toUpperCase()) : [];
    return r.is_active && perms.includes("MANAGE_SPECIFICATIONS");
  });
  for (const r of eligibleRoles) {
    const found = await userRepository.findByRole(r.role_key);
    if (found.length) return found;
  }
  return [];
};

export const requestService = {

  async submitRequest(user, payload) {
    const isICTDirector = ICT_DIRECTOR_ROLES.includes(user.role);
    const isDean        = user.role === USER_ROLES.DEAN;
    const isRegistrar   = user.role === USER_ROLES.REGISTRAR;
    const isVC          = user.role === USER_ROLES.VICE_CHANCELLOR;
    const isPrivileged  = PRIVILEGED_ROLES.includes(user.role);

    const rawItems = Array.isArray(payload.items) && payload.items.length > 0
      ? payload.items : [];
    if (rawItems.length === 0) throw new ApiError(400, "At least one item is required");

    const normalizedItems = rawItems.map((item, index) => {
  const rawItemType = String(item.item_type || item.itemType || "").trim().toUpperCase();
  if (!rawItemType) {
    throw new ApiError(400, `Item type is required for item #${index + 1}`);
  }
      return {
        itemName:               item.item_name || item.itemName || "",
        itemDescription:        item.item_description || item.itemDescription || null,
        technicalSpecifications:item.technical_specifications || item.technicalSpecifications || "",
        itemType:               rawItemType,
        quantity:               parseInt(item.quantity, 10) || 1,
        estimatedCost:          parseFloat(item.estimated_cost || item.estimatedCost) || 0,
        specificationReference: item.specification_reference || item.specificationReference || null,
        drawingReference:       item.drawing_reference || item.drawingReference || null,
        existingQuantity:       parseInt(item.existing_quantity || item.existingQuantity || 0, 10),
      };
    });

    const hasIT = normalizedItems.some((i) => i.itemType === "IT");

    let facultyCode = payload.faculty || user.faculty;

    if (facultyCode && !FACULTIES[facultyCode]) {
      const matchedCode = Object.keys(FACULTIES).find(
        (code) => FACULTIES[code].name === facultyCode
      );
      if (matchedCode) facultyCode = matchedCode;
    }

    if (isICTDirector) {
      const premises = user.role === USER_ROLES.DIRECTOR_ICT_KULIYAPITIYA
        ? "KULIYAPITIYA" : "MAKANDURA";
      const premiseFaculties = Object.entries(FACULTIES)
        .filter(([, f]) => f.premises === premises)
        .map(([code]) => code);
      facultyCode = premiseFaculties[0];
    } else if (isDean) {
      if (!facultyCode) throw new ApiError(400, "Faculty is required for Dean requests");
      if (!FACULTIES[facultyCode]) throw new ApiError(400, "Valid faculty is required");
    } else if (isRegistrar || isVC) {
      if (!facultyCode || !FACULTIES[facultyCode]) {
        facultyCode = Object.keys(FACULTIES)[0];
      }
    }

    if (isDean && (!facultyCode || !FACULTIES[facultyCode])) {
      throw new ApiError(400, "Valid faculty is required");
    }
    if (facultyCode && !FACULTIES[facultyCode]) facultyCode = null;

    const facultyInfo     = facultyCode ? FACULTIES[facultyCode] : null;
    const ictDirectorRole = facultyInfo?.ictDirectorRole || null;

    const departmentCode = payload.department || user.department || null;

    const transformedPayload = {
      requesterId:  user.id,
      items:        normalizedItems,
      fundingSource:payload.funding_source || payload.fundingSource,
      justification:payload.justification || "",
      faculty:      facultyCode,
      department:   departmentCode,
      requiredDate: payload.required_date || payload.requiredDate,
      attachments:  payload.attachments || [],
      status:       "SUBMITTED",
    };

    const created = await requestRepository.create(transformedPayload);
    await requestRepository.createItems(created.id, normalizedItems);

    const createdDate = new Date(created.created_at);
    let requestNumber;

    const primaryItemType = normalizedItems[0].itemType;
    const requesterOverride = await adminRepository.getRequestNumberConfigByRequester(user.id, primaryItemType);

    if (requesterOverride) {
      const prefix      = requesterOverride.faculty_code;
      const startSerial = requesterOverride.start_serial || 1;
      const priorCount  = await requestRepository.countByRequestIdPrefix(`${prefix}-`, created.id);
      const nextSerial  = startSerial + priorCount;
      requestNumber = buildRequestNumber({ facultyCode: prefix, departmentCode: "", serial: nextSerial, date: createdDate });
    } else if (isICTDirector) {
      const premises = user.role === USER_ROLES.DIRECTOR_ICT_KULIYAPITIYA
        ? "KULIYAPITIYA" : "MAKANDURA";
      const prefix = premises === "KULIYAPITIYA" ? "KID" : "MID";
      requestNumber = buildRequestNumber({ facultyCode: prefix, departmentCode: "", serial: created.id, date: createdDate });
    } else if (isVC) {
      requestNumber = buildRequestNumber({ facultyCode: "VC", departmentCode: "", serial: created.id, date: createdDate });
    } else if (isRegistrar) {
      requestNumber = buildRequestNumber({ facultyCode: "REGISTRAR", departmentCode: "", serial: created.id, date: createdDate });
    } else if (isDean) {
      requestNumber = buildRequestNumber({ facultyCode: facultyCode, departmentCode: "DEAN", serial: created.id, date: createdDate });
   } else {
      const prefix = facultyCode || "GEN";
      const config = await adminRepository.getRequestNumberConfig(prefix, departmentCode);
      const startSerial = config?.start_serial || 1;
      const priorCount = await requestRepository.countByFacultyDepartment(prefix, departmentCode, created.id);
      const nextSerial = startSerial + priorCount;
      requestNumber = buildRequestNumber({ facultyCode: prefix, departmentCode, serial: nextSerial, date: createdDate });
    }

    const saved = await requestRepository.updateRequestId(created.id, requestNumber);

    

    const typeApprovers = {};
    const customChains = [];

    const itemTypesInRequest = [...new Set(normalizedItems.map((i) => i.itemType))];

    for (const itemType of itemTypesInRequest) {
      const customSteps = await adminRepository.getCustomWorkflowSteps(user.id, itemType);

      if (customSteps.length > 0) {
        customChains.push({ itemType, steps: customSteps });
        continue;
      }

      if (itemType === "IT") {
        let itCheckers = await userRepository.findByRole(ictDirectorRole);
        if (!itCheckers.length) itCheckers = await userRepository.findByRole(USER_ROLES.MAINTENANCE_ENGINEER);
        if (!itCheckers.length) itCheckers = await userRepository.findByRole(USER_ROLES.SPECIFICATION_CHECKER);
        if (!itCheckers.length) itCheckers = await findUsersWithSpecPermission();
        if (!itCheckers.length) throw new ApiError(400, `No available IT specification checker${facultyInfo ? " for " + facultyInfo.name : ""}`);
        typeApprovers["IT"] = itCheckers;
      } else {
        const approverRole = await getItemTypeApproverRole(itemType);
        if (!approverRole) throw new ApiError(400, `No approver configured for item type "${itemType}". Please contact admin.`);
        let checkers = await userRepository.findByRole(approverRole);
        if (!checkers.length) throw new ApiError(400, `No users found with role ${approverRole} for ${itemType} approval.`);
        typeApprovers[itemType] = checkers;
      }
    }

    if (Object.keys(typeApprovers).length > 0 && customChains.length > 0) {
      throw new ApiError(400, "This request mixes item types with and without a custom workflow route. Submit them as separate requests.");
    }

    const hasNormalSpecReview = Object.keys(typeApprovers).length > 0;
    let assigned;

    if (hasNormalSpecReview) {
      const primaryChecker = typeApprovers["IT"]
        ? typeApprovers["IT"][0]
        : Object.values(typeApprovers)[0][0];

      assigned = await requestRepository.assignSpecificationChecker(
        saved.id,
        primaryChecker.id,
        REQUEST_STATUS.SPEC_REVIEW_PENDING,
      );

      const allTypeCheckers = Object.values(typeApprovers).flat();
      const uniqueCheckers = allTypeCheckers.filter(
        (u, idx, arr) => arr.findIndex((x) => x.id === u.id) === idx
      );

      await approvalRepository.ensureParallelSpecSlots(assigned.id, typeApprovers);

      let facultyDeans = await userRepository.findByRoleAndFaculty(USER_ROLES.DEAN, facultyCode);
      if (!facultyDeans.length) facultyDeans = await userRepository.findByRole(USER_ROLES.DEAN);
      if (facultyDeans.length > 0) {
        await approvalRepository.ensureApprovalSlots(assigned.id, facultyDeans);
      }

      const notifyIds = [user.id, ...uniqueCheckers.map((u) => u.id)];
      await notificationService.notifyUsers(notifyIds, {
        eventType: "REQUEST_SUBMITTED",
        subject:   `Purchase request submitted (${assigned.request_id})`,
        message:   `Request ${assigned.request_id} submitted with ${normalizedItems.length} item(s). Please review your assigned items.`,
      });
    } else {
      assigned = await requestRepository.updateRequestFields(saved.id, {
        fundingSource: saved.funding_source,
        department:    saved.department,
        requiredDate:  saved.required_date,
        justification: saved.justification,
        status:        REQUEST_STATUS.APPROVAL_PENDING,
      });
    }

    if (customChains.length > 0) {
      const primaryChain = customChains[0];
      const primaryChecker = primaryChain.steps[0];

      assigned = await requestRepository.assignSpecificationChecker(
        assigned.id,
        primaryChecker.id,
        REQUEST_STATUS.SPEC_REVIEW_PENDING,
      );

      const remainingPrimarySteps = primaryChain.steps.slice(1);
      if (remainingPrimarySteps.length > 0) {
        await approvalRepository.ensureSequentialApprovalSlots(
          assigned.id, remainingPrimarySteps, false,
        );
      }

      for (const { steps } of customChains.slice(1)) {
        await approvalRepository.ensureSequentialApprovalSlots(assigned.id, steps);
      }

      await notificationService.notifyUsers([user.id, primaryChecker.id], {
        eventType: "REQUEST_SUBMITTED",
        subject:   `Purchase request submitted (${assigned.request_id})`,
        message:   `Request ${assigned.request_id} submitted for specification review.`,
      });
    }

    return assigned;
  },

  async modifyRequest(user, requestId, payload) {
    if (user.role !== USER_ROLES.REQUESTING_OFFICER &&
        user.role !== USER_ROLES.WORKS_ENGINEER) {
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
      throw new ApiError(400, "Request can only be modified when returned or clarification is requested");
    }

    const rawItems = Array.isArray(payload.items) && payload.items.length > 0 ? payload.items : [];
    if (rawItems.length === 0) throw new ApiError(400, "At least one item is required");

    const normalizedItems = rawItems.map((item, index) => {
  const rawItemType = String(item.item_type || item.itemType || "").trim().toUpperCase();
  if (!rawItemType) {
    throw new ApiError(400, `Item type is required for item #${index + 1}`);
  }
      return {
        itemName:               item.item_name || item.itemName || "",
        itemDescription:        item.item_description || item.itemDescription || null,
        technicalSpecifications:item.technical_specifications || item.technicalSpecifications || "",
        itemType:               rawItemType,
        quantity:               parseInt(item.quantity, 10) || 1,
        estimatedCost:          parseFloat(item.estimated_cost || item.estimatedCost) || 0,
        specificationReference: item.specification_reference || item.specificationReference || null,
        drawingReference:       item.drawing_reference || item.drawingReference || null,
        existingQuantity:       parseInt(item.existing_quantity || item.existingQuantity || 0, 10),
      };
    });

    await requestRepository.deleteItemsByRequestId(request.id);
    await requestRepository.createItems(request.id, normalizedItems);

    const newStatus = request.status === REQUEST_STATUS.CLARIFICATION_REQUESTED
      ? REQUEST_STATUS.APPROVAL_PENDING
      : REQUEST_STATUS.SPEC_REVIEW_PENDING;

    const updated = await requestRepository.updateRequestFields(request.id, {
      fundingSource: payload.funding_source || payload.fundingSource,
      department:    payload.department,
      requiredDate:  payload.required_date || payload.requiredDate,
      justification: payload.justification,
      status:        newStatus,
    });

    if (request.status === REQUEST_STATUS.CLARIFICATION_REQUESTED) {
      await approvalRepository.resetClarificationDecision(request.id);
      const deanUsers  = await userRepository.findByRole(USER_ROLES.DEAN);
      const notifyIds  = [request.requester_id, ...deanUsers.map((u) => u.id)];
      await notificationService.notifyUsers(notifyIds, {
        eventType: "CLARIFICATION_SUBMITTED",
        subject:   `Clarification submitted (${request.request_id})`,
        message:   `Requester has submitted clarification for request ${request.request_id}.`,
      });
    } else {
      await notificationService.notifyUsers([request.specification_checker_id], {
        eventType: "REQUEST_RESUBMITTED",
        subject:   `Request resubmitted for review (${request.request_id})`,
        message:   `Requester has updated and resubmitted request ${request.request_id}.`,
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

 async getRequest(requestId, userId) {
  const request = await requestRepository.findById(requestId);
  if (!request) throw new ApiError(404, "Request not found");

  const { rows } = await query(
    `SELECT item_type FROM approvals
     WHERE purchase_request_id = $1 AND approver_id = $2 AND is_active = TRUE AND decision = 'PENDING'
     LIMIT 1`,
    [requestId, userId]
  );
  // Only the actual active approver for this request should be allowed to act on it —
  // not the requester, not unrelated users, not other approvers whose turn hasn't come.
  request.is_active_approver = rows.length > 0;
  request.approval_item_type = rows[0]?.item_type || null;
  return request;
},

  async approvedRequestsWithoutJobs() {
    return requestRepository.listApprovedWithoutJobs();
  },
};