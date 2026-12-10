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
  PROCUREMENT_STAGES,
  PROCUREMENT_TRACK_PLANS,
} from "../utils/constants.js";
import { notificationService } from "./notificationService.js";
import { urgentProcurementRepository } from "../repositories/urgentProcurementRepository.js";
import { assertCanViewRequest } from "./requestAccess.js";
import { budgetService } from "./budgetService.js";


const SPEC_ACTIVE_STATUSES = ["SPEC_REVIEW_PENDING", "SPEC_REWORK_REQUESTED"];
const SPEC_PRE_STATUSES = ["SUBMITTED"];

async function buildApprovalRoute(request) {
  const rows = await approvalRepository.listRouteByRequest(request.id);
  const steps = rows.map((r) => ({
    id: r.id,
    approver_id: r.approver_id,
    approver_name: r.approver_name,
    role: r.approver_role,
    role_label: r.role_label || null,
    order: r.approval_order,
    stage: r.item_type ? "SPEC_REVIEW" : "APPROVAL",
    item_type: r.item_type || null,
    decision: r.decision,
    is_current: r.decision === "PENDING" && r.is_active === true,
    decided_at: r.decided_at,
    comments: r.comments,
  }));

  const checkerId = request.specification_checker_id;
  if (checkerId && !steps.some((s) => Number(s.approver_id) === Number(checkerId))) {
    const { rows: cr } = await query(
      `SELECT u.full_name, u.role, sr.display_name
       FROM users u
       LEFT JOIN system_roles sr ON sr.role_key = u.role
       WHERE u.id = $1`,
      [checkerId],
    );
    if (cr[0]) {
      const active = SPEC_ACTIVE_STATUSES.includes(request.status);
      const returned = request.status === "SPEC_RETURNED_TO_REQUESTER";
      const notStarted = SPEC_PRE_STATUSES.includes(request.status);
      steps.unshift({
        id: `spec-${checkerId}`,
        approver_id: checkerId,
        approver_name: cr[0].full_name,
        role: cr[0].role,
        role_label: cr[0].display_name || null,
        order: 0,
        stage: "SPEC_REVIEW",
        item_type: null,
        decision: active || notStarted ? "PENDING" : returned ? "RETURNED" : "APPROVED",
        is_current: active,
        decided_at: null,
        comments: null,
      });
    }
  }
  return steps;
}

const PRE_PROCUREMENT_STATUSES = [
  "SUBMITTED", "SPEC_REVIEW_PENDING", "SPEC_REWORK_REQUESTED",
  "SPEC_RETURNED_TO_REQUESTER", "SPEC_CONFIRMED_BY_REQUESTER",
  "APPROVAL_PENDING", "CLARIFICATION_REQUESTED",
];

const TEC_STATUS_TEXT = {
  PENDING: "With the TEC board",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  CLARIFICATION_REQUESTED: "Clarification requested",
  RETURNED: "Returned for recall / sample",
};

function evaluateProcurementStage(key, p, request) {
  const has = !!p?.job_id;
  switch (key) {
    case "SUPPLY_BRANCH":
      return {
        done: has,
        evidence: has,
        detail: has ? `Job ${p.job_number}${p.job_method ? ` · ${p.job_method.replace(/_/g, " ")}` : ""}` : null,
        date: has ? p.job_created_at : null,
      };
    case "CLERK":
      return {
        done: has && !!p.assigned_clerk_id,
        evidence: has && !!p.assigned_clerk_id,
        detail: p?.clerk_name || null,
      };
    case "QUOTATION":
      return {
        done: has && p.quotes_received > 0,
        evidence: has && p.suppliers_invited > 0,
        detail: has && p.suppliers_invited > 0
          ? `${p.quotes_received} of ${p.suppliers_invited} supplier${p.suppliers_invited === 1 ? "" : "s"} quoted`
          : null,
      };
    case "PRICE_SCHEDULE":
      return {
        done: has && p.winner_selected,
        evidence: has && (p.price_schedule_ready || p.winner_selected),
        detail: has && p.price_schedule_ready ? (p.winner_selected ? "Supplier selected" : "Schedule prepared") : null,
      };
    case "TEC":
      return {
        done: p?.tec_status === "APPROVED",
        rejected: p?.tec_status === "REJECTED",
        evidence: !!p?.tec_status,
        detail: p?.tec_status ? (TEC_STATUS_TEXT[p.tec_status] || p.tec_status) : null,
        date: p?.tec_decided_at || p?.tec_sent_at || null,
      };
    case "COMMITTEE":
      return {
        done: p?.committee_decision === "APPROVED",
        rejected: p?.committee_decision === "REJECTED",
        evidence: !!p?.committee_type,
        detail: p?.committee_type
          ? `${p.committee_type.startsWith("MINOR") ? "Minor" : "Major"} committee${p.committee_decision ? ` · ${TEC_STATUS_TEXT[p.committee_decision] || p.committee_decision}` : " · under review"}`
          : null,
        date: p?.committee_decided_at || null,
      };
    case "PO":
      return {
        done: p?.po_count > 0 && p.po_accepted_count === p.po_count,
        evidence: p?.po_count > 0,
        detail: p?.po_count > 0 ? `${p.po_accepted_count} of ${p.po_count} accepted by supplier` : null,
        date: p?.po_created_at || null,
      };
    case "DELIVERY":
      return {
        done: p?.delivery_count > 0 && p.delivery_accepted_count === p.delivery_count,
        evidence: p?.delivery_count > 0,
        detail: p?.delivery_count > 0 ? `${p.delivery_accepted_count} of ${p.delivery_count} delivered and accepted` : null,
      };
    case "COMPLETED":
      return {
        done: request.status === "COMPLETED",
        evidence: request.status === "COMPLETED",
        date: request.status === "COMPLETED" ? request.updated_at : null,
      };
    default:
      return { done: false, evidence: false };
  }
}

const fmtMoney = (v) => `Rs. ${Number(v || 0).toFixed(2)}`;

function evaluateUrgentStage(key, u, request) {
  switch (key) {
    case "SUPPLIER_CONTACT":
      return {
        done: !!u?.quotation_recorded_at,
        evidence: !!u?.quotation_recorded_at,
        detail: u?.quotation_recorded_at ? `${u.supplier_name} · ${fmtMoney(u.quotation_amount)}` : null,
        date: u?.quotation_recorded_at || null,
      };
    case "DELIVERY":
      return {
        done: !!u?.delivery_recorded_at,
        evidence: !!u?.delivery_recorded_at,
        detail: u?.delivery_recorded_at
          ? `Delivered on ${new Date(u.delivered_on).toLocaleDateString("en-GB")}${u.delivery_note_ref ? ` · Note ${u.delivery_note_ref}` : ""}`
          : null,
        date: u?.delivery_recorded_at || null,
      };
    case "RECEIPT":
      return {
        done: !!u?.receipt_confirmed_at,
        evidence: !!u?.receipt_confirmed_at,
        detail: u?.receipt_confirmed_at ? `Confirmed by ${u.receipt_confirmed_by_name || "requester"}` : null,
        date: u?.receipt_confirmed_at || null,
      };
    case "CLERK":
      return {
        done: !!u?.assigned_clerk_id,
        evidence: !!u?.assigned_clerk_id,
        detail: u?.assigned_clerk_id ? `${u.assigned_clerk_name}${u.assigned_by_name ? ` · assigned by ${u.assigned_by_name}` : ""}` : null,
        date: u?.assigned_at || null,
      };
    case "SUPPLY_BRANCH":
      return {
        done: !!u?.submitted_at,
        evidence: !!u?.submitted_at,
        detail: u?.submitted_at
          ? `Sent by ${u.submitted_by_name || "requester"}`
          : u?.return_reason
          ? `Returned by Supply Branch: ${u.return_reason}`
          : null,
        date: u?.submitted_at || u?.returned_at || null,
      };
    case "PO":
      return {
        done: !!u?.po_generated_at,
        evidence: !!u?.po_generated_at,
        detail: u?.po_generated_at ? `PO ${u.po_number}${u.po_amount ? ` · ${fmtMoney(u.po_amount)}` : ""}${u.po_generated_by_name ? ` · by ${u.po_generated_by_name}` : ""}` : null,
        date: u?.po_generated_at || null,
      };
    case "COMPLETED":
      return {
        done: request.status === "COMPLETED",
        evidence: request.status === "COMPLETED",
        date: u?.completed_at || (request.status === "COMPLETED" ? request.updated_at : null),
      };
    default:
      return null;
  }
}

async function buildProcurementRoute(request) {
  if (request.status === "REJECTED") return null;

  const track = PROCUREMENT_TRACK_PLANS[request.procurement_method] ? request.procurement_method : "STANDARD";
  const plan = PROCUREMENT_TRACK_PLANS[track];
  const progress = await requestRepository.getProcurementProgress(request.id);
  const urgent = track === "URGENT_SQ"
    ? await urgentProcurementRepository.findByRequestId(request.id)
    : null;

  const all = PROCUREMENT_STAGES.map((def) => {
    const override = plan.overrides?.[def.key] || {};
    const result =
      (track === "URGENT_SQ" && evaluateUrgentStage(def.key, urgent, request)) ||
      evaluateProcurementStage(def.key, progress, request);
    return { ...def, ...override, ...result };
  });
  const byKey = Object.fromEntries(all.map((s) => [s.key, s]));
  const evaluated = plan.stages.map((k) => byKey[k]).filter(Boolean);
  all.forEach((s, gi) => {
    if (plan.stages.includes(s.key) || !s.evidence) return;
    let at = 0;
    for (let j = gi - 1; j >= 0; j--) {
      const idx = evaluated.findIndex((e) => e.key === all[j].key);
      if (idx !== -1) { at = idx + 1; break; }
    }
    evaluated.splice(at, 0, s);
  });

  let lastDone = -1;
  evaluated.forEach((s, i) => { if (s.done) lastDone = i; });

  const started = !PRE_PROCUREMENT_STATUSES.includes(request.status);
  let halted = false;
  let currentSet = false;

  const stages = evaluated.map((s, i) => {
    let state;
    if (halted) state = "NOT_REACHED";
    else if (s.rejected) { state = "REJECTED"; halted = true; }
    else if (s.done || i < lastDone) state = "DONE";
    else if (started && !currentSet) { state = "CURRENT"; currentSet = true; }
    else state = "WAITING";

    return {
      key: s.key,
      owner: s.owner || null,
      label: s.label,
      detail: s.detail || (state === "DONE" ? null : s.waiting),
      date: s.date || null,
      state,
    };
  });

  return { track, track_label: plan.label, started, stages };
}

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

// A custom workflow's first step is only a specification review if that
// person's role actually does spec review. Admins routinely build routes
// whose first step is a pure approver (a Dean, the VC). Forcing those into
// SPEC_REVIEW_PENDING parked the request in a queue their interface never
// renders, so the request silently disappeared from everyone's screen.
// Procurement tracks the requester can pick. STANDARD goes through the TEC;
// URGENT_SQ is the single-quotation route and always needs a justification.
// Kept here (not in the DB) because these are the two branches the UI offers —
// which approval chain each one takes is configured per route by the admin.
const PROCUREMENT_TRACKS = ["STANDARD", "URGENT_SQ"];

const roleDoesSpecReview = async (roleKey) => {
  if (!roleKey) return false;

  // Legacy roles that have always been spec checkers.
  if (
    roleKey === USER_ROLES.SPECIFICATION_CHECKER ||
    roleKey === USER_ROLES.MAINTENANCE_ENGINEER ||
    ICT_DIRECTOR_ROLES.includes(roleKey)
  ) {
    return true;
  }

  const roles = await adminRepository.getAllRoles();
  const role = roles.find((r) => r.role_key === roleKey);
  if (!role) return false;

  if (role.work_queue_type === "SPEC_REVIEW") return true;

  const perms = Array.isArray(role.permissions)
    ? role.permissions.map((p) => String(p).toUpperCase())
    : [];
  return perms.includes("MANAGE_SPECIFICATIONS");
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

      // Whitelisted, so an arbitrary string can't be stored and later matched
      // against a workflow route the requester wasn't meant to reach.
      procurementMethod: PROCUREMENT_TRACKS.includes(
        payload.procurement_method || payload.procurementMethod
      ) ? (payload.procurement_method || payload.procurementMethod) : "STANDARD",

      urgencyJustification:
        (payload.urgency_justification || payload.urgencyJustification || "").trim() || null,
    };

    if (transformedPayload.procurementMethod === "URGENT_SQ" &&
        !transformedPayload.urgencyJustification) {
      throw new ApiError(400, "A justification is required for urgent single-quotation requests");
    }

    const budgetAcknowledged = payload.budget_override === true || payload.budgetOverride === true;
    await budgetService.precheckSubmission(
      user,
      transformedPayload.fundingSource,
      normalizedItems.reduce((sum, i) => sum + (i.estimatedCost || 0), 0),
      budgetAcknowledged,
    );

    const created = await requestRepository.create(transformedPayload);
    await requestRepository.createItems(created.id, normalizedItems);
    await budgetService.reserveForRequest(user, created.id, transformedPayload.fundingSource, budgetAcknowledged);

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
    let urgentNoApproval = false;

    const itemTypesInRequest = [...new Set(normalizedItems.map((i) => i.itemType))];

    // Total drives cost-banded routes (e.g. urgent single quotation only
    // under LKR 200,000). Computed from the items, not a client-supplied
    // figure, so a crafted payload can't select a cheaper approval chain.
    const requestTotalCost = normalizedItems.reduce(
      (sum, i) => sum + (parseFloat(i.estimatedCost) || 0), 0
    );

    for (const itemType of itemTypesInRequest) {
      const matched = await adminRepository.findMatchingWorkflow({
        requesterId:       user.id,
        itemType,
        procurementMethod: saved.procurement_method || null,
        totalCost:         requestTotalCost,
      });

      const customSteps = matched
        ? await adminRepository.getWorkflowStepsById(matched.id)
        : [];

      if (matched && matched.procurement_method === "URGENT_SQ" && customSteps.length === 0) {
        urgentNoApproval = true;
        continue;
      }

      if (customSteps.length > 0) {
        customChains.push({
          itemType,
          steps:         customSteps,
          terminalStage: matched.terminal_stage,
        });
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
      if (!facultyDeans.length && FACULTIES[facultyCode]) {
        facultyDeans = await userRepository.findByRoleAndFaculty(USER_ROLES.DEAN, FACULTIES[facultyCode].name);
      }
      if (!facultyDeans.length) facultyDeans = await userRepository.findByRole(USER_ROLES.DEAN);
      if (facultyDeans.length > 0) {
        await approvalRepository.ensureApprovalSlots(assigned.id, facultyDeans);
      }

      const notifyIds = [user.id, ...uniqueCheckers.map((u) => u.id)];
      await notificationService.notifyUsers(notifyIds, {
        eventType: "REQUEST_SUBMITTED",
        entityId: assigned.id,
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

    if (urgentNoApproval && !hasNormalSpecReview && customChains.length === 0) {
      assigned = await requestRepository.updateStatus(assigned.id, REQUEST_STATUS.APPROVED);
      await notificationService.notifyUsers([user.id], {
        eventType: "REQUEST_APPROVED_FINAL",
        entityId: assigned.id,
        subject: `Urgent request approved (${assigned.request_id})`,
        message: `Request ${assigned.request_id} is approved. Contact the supplier, record the quotation and delivery, then send it to Supply Branch from the request page.`,
      });
    }

    if (customChains.length > 0) {
      const primaryChain = customChains[0];
      const primaryChecker = primaryChain.steps[0];
      const firstStepIsSpecReview = await roleDoesSpecReview(primaryChecker.role);

      if (firstStepIsSpecReview) {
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
      } else {
        // No spec-review stage in this route: the whole chain is approvals,
        // and step 1 becomes the first active approver.
        assigned = await requestRepository.updateRequestFields(assigned.id, {
          fundingSource: saved.funding_source,
          department:    saved.department,
          requiredDate:  saved.required_date,
          justification: saved.justification,
          status:        REQUEST_STATUS.APPROVAL_PENDING,
        });

        await approvalRepository.ensureSequentialApprovalSlots(
          assigned.id, primaryChain.steps, true,
        );
      }

      for (const { steps } of customChains.slice(1)) {
        await approvalRepository.ensureSequentialApprovalSlots(assigned.id, steps);
      }

      await notificationService.notifyUsers([user.id, primaryChecker.id], {
        eventType: "REQUEST_SUBMITTED",
        entityId: assigned.id,
        subject:   `Purchase request submitted (${assigned.request_id})`,
        message:   firstStepIsSpecReview
          ? `Request ${assigned.request_id} submitted for specification review.`
          : `Request ${assigned.request_id} submitted and is now awaiting approval.`,
      });
    }

    return assigned;
  },

  async modifyRequest(user, requestId, payload) {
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

    // A request routed through a custom workflow with no spec-review stage has
    // no specification_checker_id, so sending it back there on resubmission
    // would strand it the same way. Those go straight back to approval.
    const newStatus = request.status === REQUEST_STATUS.CLARIFICATION_REQUESTED
      ? REQUEST_STATUS.APPROVAL_PENDING
      : request.specification_checker_id
        ? REQUEST_STATUS.SPEC_REVIEW_PENDING
        : REQUEST_STATUS.APPROVAL_PENDING;

    const updated = await requestRepository.updateRequestFields(request.id, {
      fundingSource: payload.funding_source || payload.fundingSource,
      department:    payload.department,
      requiredDate:  payload.required_date || payload.requiredDate,
      justification: payload.justification,
      status:        newStatus,
    });

    await budgetService.syncRequest(request.id);

    if (request.status === REQUEST_STATUS.CLARIFICATION_REQUESTED) {
      await approvalRepository.resetClarificationDecision(request.id);
      const approverIds = await approvalRepository.activeApproverIds(request.id);
      const notifyIds  = [request.requester_id, ...approverIds];
      await notificationService.notifyUsers(notifyIds, {
        eventType: "CLARIFICATION_SUBMITTED",
        entityId: request.id,
        subject:   `Clarification submitted (${request.request_id})`,
        message:   `Requester has submitted clarification for request ${request.request_id}.`,
      });
    } else if (request.specification_checker_id) {
      await notificationService.notifyUsers([request.specification_checker_id], {
        eventType: "REQUEST_RESUBMITTED",
        entityId: request.id,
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

 async getRequest(requestId, user) {
  const request = await requestRepository.findById(requestId);
  if (!request) throw new ApiError(404, "Request not found");
  await assertCanViewRequest(user, request);
  const userId = user.id;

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
  request.attachment_files = await requestRepository.getAttachmentsByRequestId(requestId);
  request.approval_route = await buildApprovalRoute(request);
  request.procurement_route = await buildProcurementRoute(request);
  return request;
},

  async addAttachments(user, requestId, itemIndex, files) {
    if (!files || files.length === 0) {
      throw new ApiError(400, "No files were uploaded");
    }

    const request = await requestRepository.findById(requestId);
    if (!request) throw new ApiError(404, "Request not found");

    if (Number(request.requester_id) !== Number(user.id)) {
      throw new ApiError(403, "You can only attach documents to your own requests");
    }

    const normalizedIndex =
      itemIndex === undefined || itemIndex === null || itemIndex === ""
        ? null
        : parseInt(itemIndex, 10);

    if (normalizedIndex !== null && Number.isNaN(normalizedIndex)) {
      throw new ApiError(400, "Invalid item index");
    }

    return requestRepository.addAttachments(
      request.id,
      normalizedIndex,
      user.id,
      files
    );
  },

  async itemProgress(user, requestId) {
    const request = await requestRepository.findById(requestId);
    if (!request) throw new ApiError(404, "Request not found");
    await assertCanViewRequest(user, request);
    const rows = await requestRepository.getItemProgress(requestId);

    if (request.procurement_method === "URGENT_SQ") {
      const u = await urgentProcurementRepository.findByRequestId(requestId);
      const steps = [
        ["SUPPLIER", !!u?.quotation_recorded_at],
        ["DELIVERY", !!u?.delivery_recorded_at],
        ["RECEIPT", !!u?.receipt_confirmed_at],
        ["SUPPLY_BRANCH", !!u?.submitted_at],
        ["PO", !!u?.po_generated_at],
        ["CLOSE", request.status === "COMPLETED"],
      ];
      let lastDone = -1;
      steps.forEach(([, done], i) => { if (done) lastDone = i; });
      const stage = lastDone === steps.length - 1 ? "DONE" : steps[lastDone + 1][0];
      const received = !!(u?.receipt_confirmed_at || u?.submitted_at);

      const items = rows.map((r) => ({
        item_id: Number(r.item_id),
        item_name: r.item_name,
        quantity: r.quantity,
        estimated_cost: r.estimated_cost,
        stage,
        received,
        job: null,
        handled_by: u?.assigned_clerk_name || null,
        po: u?.po_generated_at ? {
          number: u.po_number,
          supplier: u.supplier_name,
          date: u.po_date,
          amount: u.po_amount,
        } : null,
      }));

      return {
        track: "URGENT_SQ",
        request_status: request.status,
        total: items.length,
        delivered: received ? items.length : 0,
        in_jobs: 0,
        jobs: [],
        items,
      };
    }

    const stageOf = (r) => {
      if (!r.job_id) {
        if (["APPROVED", "PROCUREMENT_STARTED"].includes(request.status)) return "WAITING";
        return "NOT_STARTED";
      }
      if (r.tec_status === "REJECTED" || r.committee_decision === "REJECTED") return "HALTED";
      const itemDelivered = r.item_po_status === "ACCEPTED";
      const jobDelivered = r.po_count > 0 && r.po_accepted === r.po_count;
      if (itemDelivered || (!r.item_po_number && jobDelivered)) return "DELIVERED";
      if (r.po_count > 0) return "PO_GENERATED";
      if (r.committee_status || r.committee_decision) return "COMMITTEE";
      if (r.tec_sent_at) return "TEC";
      if (r.suppliers_invited > 0) return "QUOTATIONS";
      return "JOB_CREATED";
    };

    const items = rows.map((r) => ({
      item_id: Number(r.item_id),
      item_name: r.item_name,
      quantity: r.quantity,
      estimated_cost: r.estimated_cost,
      stage: stageOf(r),
      job: r.job_id ? {
        id: Number(r.job_id),
        job_number: r.job_number,
        status: r.job_status,
        method: r.procurement_method,
        created_at: r.job_created_at,
        clerk_name: r.clerk_name,
        suppliers_invited: r.suppliers_invited,
        quotes_received: r.quotes_received,
        tec_status: r.tec_status,
        committee_type: r.committee_type,
        committee_decision: r.committee_decision,
        po_count: r.po_count,
        po_accepted: r.po_accepted,
      } : null,
      po: r.item_po_number ? {
        number: r.item_po_number,
        status: r.item_po_status,
        supplier: r.item_supplier,
        date: r.item_po_date,
        amount: r.item_po_amount,
      } : null,
    }));

    const delivered = items.filter((i) => i.stage === "DELIVERED").length;
    return {
      request_status: request.status,
      total: items.length,
      delivered,
      in_jobs: items.filter((i) => i.job).length,
      jobs: [...new Set(items.filter((i) => i.job).map((i) => i.job.job_number))],
      items,
    };
  },

  async listAttachments(user, requestId) {
    const request = await requestRepository.findById(requestId);
    if (!request) throw new ApiError(404, "Request not found");
    await assertCanViewRequest(user, request);
    return requestRepository.getAttachmentsByRequestId(request.id);
  },

  async getAttachmentForDownload(user, attachmentId) {
    const attachment = await requestRepository.getAttachmentById(attachmentId);
    if (!attachment) throw new ApiError(404, "Attachment not found");
    const request = await requestRepository.findById(attachment.purchase_request_id);
    await assertCanViewRequest(user, request);
    return attachment;
  },

  async removeAttachment(user, attachmentId) {
    const attachment = await requestRepository.getAttachmentById(attachmentId);
    if (!attachment) throw new ApiError(404, "Attachment not found");

    const isOwner =
      Number(attachment.requester_id) === Number(user.id) ||
      Number(attachment.uploaded_by) === Number(user.id);

    if (!isOwner) {
      throw new ApiError(403, "You can only remove documents you uploaded");
    }

    await requestRepository.deleteAttachment(attachmentId, user.id);
    return attachment;
  },

  async approvedRequestsWithoutJobs() {
    return requestRepository.listApprovedWithoutJobs();
  },
};