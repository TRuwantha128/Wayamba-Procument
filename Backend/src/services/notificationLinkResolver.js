import { query } from "../config/db.js";

const has = (user, ...perms) => {
  const own = (user.permissions || []).map((p) => String(p).toUpperCase());
  return perms.some((p) => own.includes(p));
};

const isSupply = (user) => has(user, "VIEW_PROCUREMENT", "MANAGE_QUOTATIONS", "MANAGE_SUPPLIERS");

// Supplier work tabs: inside the supply branch page for supply branch, otherwise the "Supplier Work" page.
const supplierWorkBase = (user) => (isSupply(user) ? "/supply-branch" : "/supplier-work");

const hasWorkQueue = (user) =>
  has(user, "APPROVE_REQUESTS", "MANAGE_SPECIFICATIONS", "MANAGE_DELIVERY") || isSupply(user);

const jobIdOf = (ctx) => (ctx.entityType === "JOB" ? ctx.entityId : ctx.po?.job_id || null);

export const AREAS = {
  myRequest: (ctx) =>
    ctx.entityType === "REQUEST" && ctx.request && Number(ctx.request.requester_id) === ctx.userId
      ? `/request/${ctx.entityId}`
      : null,

  specReview: (ctx) =>
    ctx.entityType === "REQUEST" && has(ctx.user, "MANAGE_SPECIFICATIONS")
      ? `/specification-review?request=${ctx.entityId}`
      : null,

  approvals: (ctx) => {
    if (ctx.entityType !== "REQUEST" || !has(ctx.user, "APPROVE_REQUESTS")) return null;
    return ctx.pendingApproval ? `/approvals?request=${ctx.entityId}` : null;
  },

  approvalHistory: (ctx) =>
    has(ctx.user, "VIEW_APPROVAL_HISTORY", "APPROVE_REQUESTS") ? "/approval-history" : null,

  supplyBranch: (ctx) => (isSupply(ctx.user) ? "/supply-branch" : null),

  supplierPortal: (ctx) => (has(ctx.user, "SUPPLIER_PORTAL") ? `${supplierWorkBase(ctx.user)}?tab=supplier-portal` : null),

  supplierMessages: (ctx) => (has(ctx.user, "SUPPLIER_PORTAL") ? `${supplierWorkBase(ctx.user)}?tab=supplier-messages` : null),

  gatePassApprovals: (ctx) => (has(ctx.user, "GATE_PASS_APPROVE") ? `${supplierWorkBase(ctx.user)}?tab=gate-passes` : null),

  requestPage: (ctx) => (ctx.entityType === "REQUEST" ? `/request/${ctx.entityId}` : null),

  purchaseOrders: (ctx) => {
    const jobId = jobIdOf(ctx);
    if (!jobId || !has(ctx.user, "MANAGE_PURCHASE_ORDERS", "VIEW_ALL_PURCHASE_ORDERS")) return null;
    return `/procurement-orders/${jobId}`;
  },

  deliveryDesk: (ctx) => {
    const jobId = jobIdOf(ctx);
    if (!jobId) return null;
    if (!has(ctx.user, "MANAGE_PURCHASE_ORDERS", "MANAGE_DELIVERY") && !isSupply(ctx.user)) return null;
    return `/procurement-orders/${jobId}/delivery`;
  },

  clerkJob: (ctx) => {
    const jobId = jobIdOf(ctx);
    return jobId && has(ctx.user, "MANAGE_DELIVERY") ? `/clerk-jobs/${jobId}` : null;
  },

  tec: (ctx) => (has(ctx.user, "TEC_BOARD_ACCESS") ? "/tec-my-work" : null),

  committee: (ctx) => (has(ctx.user, "COMMITTEE_ACCESS") ? "/committee-my-work" : null),

  myRequestsInJob: (ctx) =>
    ctx.entityType === "JOB" && ctx.requesterInJob ? "/my-requests" : null,

  myDelivery: (ctx) => {
    if (ctx.entityType !== "PURCHASE_ORDER") return null;
    if (ctx.deliveryLineToken) return `/deliveries?line=${ctx.deliveryLineToken}`;
    return has(ctx.user, "SUBMIT_REQUESTS") ? "/deliveries" : null;
  },

  budgets: (ctx) => (has(ctx.user, "MANAGE_BUDGETS") ? "/budgets" : null),

  myBudget: () => "/my-budget",
};

const homeFor = (user) => {
  if (hasWorkQueue(user)) return "/dashboard";
  if (has(user, "SUBMIT_REQUESTS")) return "/my-requests";
  if (has(user, "TEC_BOARD_ACCESS")) return "/tec-my-work";
  if (has(user, "COMMITTEE_ACCESS")) return "/committee-my-work";
  if (has(user, "MANAGE_PURCHASE_ORDERS")) return "/procurement-orders";
  return "/";
};

const idsOf = (rows, type) => [
  ...new Set(rows.filter((r) => r.entity_type === type && r.entity_id).map((r) => Number(r.entity_id))),
];

const safeQuery = async (sql, params) => {
  try {
    const { rows } = await query(sql, params);
    return rows;
  } catch {
    return [];
  }
};

async function loadContext(user, rows) {
  const userId = Number(user.id);
  const requestIds = idsOf(rows, "REQUEST");
  const jobIds = idsOf(rows, "JOB");
  const poIds = idsOf(rows, "PURCHASE_ORDER");

  const [requests, pending, jobMembership, pos, lines] = await Promise.all([
    requestIds.length
      ? safeQuery(`SELECT id, requester_id FROM purchase_requests WHERE id = ANY($1::bigint[])`, [requestIds])
      : [],
    requestIds.length
      ? safeQuery(
          `SELECT DISTINCT purchase_request_id FROM approvals
            WHERE approver_id = $1 AND decision = 'PENDING' AND purchase_request_id = ANY($2::bigint[])`,
          [userId, requestIds]
        )
      : [],
    jobIds.length
      ? safeQuery(
          `SELECT DISTINCT ji.job_id FROM job_items ji
             JOIN purchase_requests pr ON pr.id = ji.purchase_request_id
            WHERE pr.requester_id = $1 AND ji.job_id = ANY($2::bigint[])`,
          [userId, jobIds]
        )
      : [],
    poIds.length
      ? safeQuery(`SELECT id, job_id FROM purchase_orders WHERE id = ANY($1::bigint[])`, [poIds])
      : [],
    poIds.length
      ? safeQuery(
          `SELECT po_id, token FROM delivery_lines WHERE requester_id = $1 AND po_id = ANY($2::bigint[])`,
          [userId, poIds]
        )
      : [],
  ]);

  return {
    requests: new Map(requests.map((r) => [Number(r.id), r])),
    pending: new Set(pending.map((r) => Number(r.purchase_request_id))),
    jobsAsRequester: new Set(jobMembership.map((r) => Number(r.job_id))),
    pos: new Map(pos.map((r) => [Number(r.id), r])),
    lines: new Map(lines.map((r) => [Number(r.po_id), r.token])),
  };
}

export async function resolveLinks(user, rows, describe) {
  const data = await loadContext(user, rows);
  const home = homeFor(user);
  const userId = Number(user.id);

  return rows.map((row) => {
    if (row.link) return row.link;
    const meta = describe(row.event_type);
    const entityType = row.entity_type || meta.entity;
    const entityId = row.entity_id ? Number(row.entity_id) : null;
    const ctx = {
      user,
      userId,
      entityType,
      entityId,
      request: entityType === "REQUEST" ? data.requests.get(entityId) : null,
      pendingApproval: entityType === "REQUEST" && data.pending.has(entityId),
      requesterInJob: entityType === "JOB" && data.jobsAsRequester.has(entityId),
      po: entityType === "PURCHASE_ORDER" ? data.pos.get(entityId) : null,
      deliveryLineToken: entityType === "PURCHASE_ORDER" ? data.lines.get(entityId) : null,
    };
    for (const area of meta.areas || []) {
      const fn = AREAS[area];
      const link = fn ? fn(ctx) : null;
      if (link) return link;
    }
    if (ctx.request && Number(ctx.request.requester_id) === userId) return `/request/${entityId}`;
    return home;
  });
}
