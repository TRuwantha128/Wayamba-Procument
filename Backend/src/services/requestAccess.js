import { query } from "../config/db.js";
import { ApiError } from "../utils/apiError.js";
import { FACULTIES } from "../utils/constants.js";

const PRE_APPROVAL_STATUSES = [
  "SUBMITTED",
  "SPEC_REVIEW_PENDING",
  "SPEC_REWORK_REQUESTED",
  "SPEC_RETURNED_TO_REQUESTER",
  "SPEC_CONFIRMED_BY_REQUESTER",
  "APPROVAL_PENDING",
  "CLARIFICATION_REQUESTED",
  "REJECTED",
];

const PROCUREMENT_PERMS = [
  "VIEW_PROCUREMENT",
  "MANAGE_QUOTATIONS",
  "MANAGE_SUPPLIERS",
  "MANAGE_PURCHASE_ORDERS",
  "VIEW_ALL_PURCHASE_ORDERS",
];

const EVALUATION_PERMS = ["TEC_BOARD_ACCESS", "COMMITTEE_ACCESS"];

const facultyCode = (name) => {
  if (!name) return null;
  if (FACULTIES[name]) return name;
  return Object.keys(FACULTIES).find((c) => FACULTIES[c].name === name) || name;
};

const has = (user, perm) => (user?.permissions || []).includes(perm);

async function relationTo(requestId, userId) {
  const { rows } = await query(
    `SELECT
       EXISTS (
         SELECT 1 FROM approvals a
         WHERE a.purchase_request_id = $1 AND a.approver_id = $2
       ) AS is_approver,
       EXISTS (
         SELECT 1 FROM specification_reviews sr
         WHERE sr.purchase_request_id = $1 AND sr.checker_id = $2
       ) AS is_reviewer,
       EXISTS (
         SELECT 1 FROM jobs j
         WHERE j.assigned_clerk_id = $2
           AND (j.purchase_request_id = $1
                OR j.id IN (SELECT ji.job_id FROM job_items ji WHERE ji.purchase_request_id = $1))
       ) OR EXISTS (
         SELECT 1 FROM urgent_procurements up
         WHERE up.purchase_request_id = $1 AND up.assigned_clerk_id = $2
       ) AS is_clerk,
       EXISTS (
         SELECT 1 FROM jobs j
         WHERE j.purchase_request_id = $1
            OR j.id IN (SELECT ji.job_id FROM job_items ji WHERE ji.purchase_request_id = $1)
       ) AS has_job`,
    [requestId, userId],
  );
  return rows[0] || {};
}

export async function canViewRequest(user, request) {
  if (!user || !request) return false;
  const uid = Number(user.id);

  if (Number(request.requester_id) === uid) return true;
  if (Number(request.specification_checker_id) === uid) return true;
  if (user.is_admin) return true;
  if (has(user, "VIEW_VC_MONITOR")) return true;
  if (has(user, "VIEW_OWN_MONITOR") && user.faculty && facultyCode(user.faculty) === request.faculty) return true;

  const rel = await relationTo(request.id, uid);
  if (rel.is_approver || rel.is_reviewer || rel.is_clerk) return true;

  const pastApproval = !PRE_APPROVAL_STATUSES.includes(request.status);
  if (pastApproval && PROCUREMENT_PERMS.some((p) => has(user, p))) return true;
  if (rel.has_job && EVALUATION_PERMS.some((p) => has(user, p))) return true;

  return false;
}

export async function assertCanViewRequest(user, request) {
  if (!(await canViewRequest(user, request))) {
    throw new ApiError(403, "You don't have access to this request");
  }
}
