import { budgetRepository as repo } from "../repositories/budgetRepository.js";
import { adminRepository } from "../repositories/adminRepository.js";
import { notificationService } from "./notificationService.js";
import { ApiError } from "../utils/apiError.js";
import { FUNDING_SOURCES } from "../utils/constants.js";

export const MANAGE_BUDGETS = "MANAGE_BUDGETS";

const FUNDING_LABELS = {
  MPP: "MPP (Master Procurement Plan)",
  SELF_FUND: "Self Fund",
  SPECIAL_FUND: "Special Fund",
};

const USES_BUDGET_PERMS = ["SUBMIT_REQUESTS", "APPROVE_REQUESTS"];
const PROCUREMENT_SIDE_PERMS = [
  MANAGE_BUDGETS, "VIEW_PROCUREMENT", "MANAGE_QUOTATIONS", "MANAGE_SUPPLIERS",
  "MANAGE_PURCHASE_ORDERS", "VIEW_ALL_PURCHASE_ORDERS", "MANAGE_DELIVERY", "MANAGE_ASSISTANT",
];

const num = (v) => {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : 0;
};
const round2 = (n) => Math.round(n * 100) / 100;
const money = (n) => `Rs. ${num(n).toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const hasPerm = (user, p) => (user?.permissions || []).map((x) => String(x).toUpperCase()).includes(p);
const canManage = (user) => hasPerm(user, MANAGE_BUDGETS);
const assertManage = (user) => {
  if (!canManage(user)) throw new ApiError(403, "You do not have permission to manage budgets");
};

const assertSource = (fundingSource) => {
  if (!FUNDING_SOURCES.includes(fundingSource)) throw new ApiError(400, "Invalid funding source");
};

const pad = (n) => String(n).padStart(2, "0");
const toDateStr = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseDateStr = (s) => {
  if (s instanceof Date) return new Date(s.getFullYear(), s.getMonth(), s.getDate());
  const [y, m, d] = String(s).slice(0, 10).split("-").map(Number);
  return new Date(y, m - 1, d);
};
const addDays = (d, days) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);

const figures = (b) => {
  const allocated = num(b.amount);
  const subAllocated = num(b.sub_allocated);
  const reserved = num(b.reserved);
  const spent = num(b.spent);
  return {
    allocated,
    sub_allocated: subAllocated,
    reserved,
    spent,
    available: round2(allocated - subAllocated - reserved - spent),
  };
};

const shapeBudget = (b) => ({
  id: Number(b.id),
  year_id: Number(b.year_id),
  funding_source: b.funding_source,
  parent_budget_id: b.parent_budget_id ? Number(b.parent_budget_id) : null,
  note: b.note,
  holder: {
    id: Number(b.holder_user_id),
    name: b.holder_name,
    email: b.holder_email,
    role: b.holder_role,
    faculty: b.holder_faculty,
    department: b.holder_department,
  },
  request_count: b.request_count,
  updated_at: b.updated_at,
  ...figures(b),
});

const decorate = async (rows) => {
  const budgets = rows.map(shapeBudget);
  const ids = budgets.map((b) => b.id);
  const [members, usage] = await Promise.all([repo.listMembers(ids), repo.listMemberUsage(ids)]);
  const usageKey = (bid, uid) => `${bid}:${uid}`;
  const usageMap = new Map(usage.map((u) => [usageKey(Number(u.budget_id), Number(u.user_id)), u]));

  for (const b of budgets) {
    b.members = members
      .filter((m) => Number(m.budget_id) === b.id)
      .map((m) => {
        const u = usageMap.get(usageKey(b.id, Number(m.user_id)));
        return {
          id: Number(m.user_id), name: m.full_name, email: m.email, role: m.role,
          faculty: m.faculty, department: m.department,
          reserved: num(u?.reserved), spent: num(u?.spent), request_count: u?.request_count || 0,
        };
      });
    const own = usageMap.get(usageKey(b.id, b.holder.id));
    b.holder.reserved = num(own?.reserved);
    b.holder.spent = num(own?.spent);
    b.holder.request_count = own?.request_count || 0;
  }
  return budgets;
};

const descendantsOf = (all, rootIds) => {
  const result = new Set(rootIds);
  let added = true;
  while (added) {
    added = false;
    for (const b of all) {
      if (b.parent_budget_id && result.has(Number(b.parent_budget_id)) && !result.has(Number(b.id))) {
        result.add(Number(b.id));
        added = true;
      }
    }
  }
  return result;
};

const ancestorsOf = (all, id) => {
  const byId = new Map(all.map((b) => [Number(b.id), b]));
  const chain = [];
  let cur = byId.get(Number(id));
  const seen = new Set();
  while (cur && cur.parent_budget_id && !seen.has(Number(cur.id))) {
    seen.add(Number(cur.id));
    const parent = byId.get(Number(cur.parent_budget_id));
    if (!parent) break;
    chain.push(parent);
    cur = parent;
  }
  return chain;
};

const nextYearLabel = async (startsOn) => {
  const base = String(startsOn.getFullYear());
  const years = await repo.listYears();
  const taken = new Set(years.map((y) => y.label));
  if (!taken.has(base)) return base;
  let i = 2;
  while (taken.has(`${base} (${i})`)) i++;
  return `${base} (${i})`;
};

const nextAutoResetDate = (startsOn, mmdd) => {
  const [mm, dd] = mmdd.split("-").map(Number);
  const start = parseDateStr(startsOn);
  let candidate = new Date(start.getFullYear(), mm - 1, dd);
  if (candidate <= start) candidate = new Date(start.getFullYear() + 1, mm - 1, dd);
  return candidate;
};

const eligibleFilter = (acc) => {
  const perms = (acc.permissions || []).map((p) => String(p).toUpperCase());
  if (!perms.some((p) => USES_BUDGET_PERMS.includes(p))) return false;
  if (perms.some((p) => PROCUREMENT_SIDE_PERMS.includes(p))) return false;
  return true;
};

const validateMembers = async ({ yearId, fundingSource, holderId, memberIds, budgetId }) => {
  const cleaned = [...new Set((memberIds || []).map(Number).filter((n) => Number.isInteger(n) && n > 0))]
    .filter((id) => id !== Number(holderId));
  if (!cleaned.length) return [];

  const accounts = await repo.listEligibleAccounts();
  const activeIds = new Set(accounts.map((a) => Number(a.id)));
  const unknown = cleaned.filter((id) => !activeIds.has(id));
  if (unknown.length) throw new ApiError(400, "One or more selected accounts are not active");

  const assignments = await repo.findAssignmentsForYear(yearId, fundingSource);
  const clash = assignments.find(
    (a) => cleaned.includes(Number(a.user_id)) && Number(a.budget_id) !== Number(budgetId || 0)
  );
  if (clash) {
    const acc = accounts.find((a) => Number(a.id) === Number(clash.user_id));
    throw new ApiError(
      400,
      `${acc?.full_name || "An account"} already ${clash.kind === "holder" ? "has its own budget" : "uses another budget"} for this funding source`
    );
  }
  return cleaned;
};

const log = async (userId, action, targetId, details) => {
  try {
    await adminRepository.logAction(userId, action, "budget", targetId || null, details || {});
  } catch {}
};

const budgetRequestView = async (commitment) => {
  const budgetRow = await repo.getBudget(commitment.budget_id);
  if (!budgetRow) return null;
  const budget = shapeBudget(budgetRow);
  const year = await repo.getYear(budget.year_id);
  const estimate = num(commitment.estimated_amount);
  const actual = commitment.actual_amount === null ? null : num(commitment.actual_amount);
  const pending = actual === null ? estimate : num(commitment.pending_estimate);

  const ahead = await repo.usageAheadOf(budget.id, commitment.id);
  const availableExcluding = round2(budget.allocated - budget.sub_allocated - ahead.reservedBefore - ahead.spentOthers);
  const needed = round2((actual || 0) + pending);

  return {
    budget,
    year,
    request: {
      id: Number(commitment.purchase_request_id),
      estimate,
      actual,
      pending,
      over_budget_ack: !!commitment.over_budget_ack,
    },
    available_excluding_this: availableExcluding,
    over: needed > availableExcluding,
  };
};

export const budgetService = {
  FUNDING_SOURCES,

  async meta(user) {
    const [activeYear, years, autoReset] = await Promise.all([
      repo.getActiveYear(),
      repo.listYears(),
      repo.getSetting("auto_reset_date"),
    ]);
    return {
      funding_sources: FUNDING_SOURCES.map((key) => ({ key, label: FUNDING_LABELS[key] || key })),
      active_year: activeYear,
      years,
      auto_reset_date: autoReset || "",
      next_auto_reset: activeYear && autoReset ? toDateStr(nextAutoResetDate(activeYear.starts_on, autoReset)) : null,
      can_manage: canManage(user),
    };
  },

  async listForManager(user, { yearId, fundingSource }) {
    assertManage(user);
    assertSource(fundingSource);
    const year = yearId ? await repo.getYear(yearId) : await repo.getActiveYear();
    if (!year) throw new ApiError(404, "Budget year not found");
    const rows = await repo.listBudgets(year.id, fundingSource);
    return { year, budgets: await decorate(rows) };
  },

  async listAccounts(user, fundingSource) {
    assertManage(user);
    assertSource(fundingSource);
    const year = await repo.getActiveYear();
    const [accounts, assignments] = await Promise.all([
      repo.listEligibleAccounts(),
      year ? repo.findAssignmentsForYear(year.id, fundingSource) : [],
    ]);
    const byUser = new Map(assignments.map((a) => [Number(a.user_id), a]));
    return accounts.filter(eligibleFilter).map((a) => {
      const assigned = byUser.get(Number(a.id));
      return {
        id: Number(a.id),
        name: a.full_name,
        email: a.email,
        role: a.role,
        role_name: a.role_name,
        faculty: a.faculty,
        department: a.department,
        assigned_budget_id: assigned ? Number(assigned.budget_id) : null,
        assigned_as: assigned ? assigned.kind : null,
      };
    });
  },

  async create(user, body) {
    assertManage(user);
    const fundingSource = String(body.funding_source || "").toUpperCase();
    assertSource(fundingSource);
    const year = await repo.getActiveYear();
    if (!year) throw new ApiError(400, "No active budget year");

    const holderId = Number(body.holder_user_id);
    const amount = round2(num(body.amount));
    if (!holderId) throw new ApiError(400, "Select the account that receives this budget");
    if (!(amount >= 0)) throw new ApiError(400, "Amount must be zero or more");

    const accounts = await repo.listEligibleAccounts();
    const holder = accounts.find((a) => Number(a.id) === holderId);
    if (!holder) throw new ApiError(400, "Selected account is not active");

    const assignments = await repo.findAssignmentsForYear(year.id, fundingSource);
    const existing = assignments.find((a) => Number(a.user_id) === holderId);
    if (existing) {
      throw new ApiError(400, `${holder.full_name} already ${existing.kind === "holder" ? "has a budget" : "uses another budget"} for this funding source this year`);
    }

    let parentId = body.parent_budget_id ? Number(body.parent_budget_id) : null;
    if (parentId) {
      const parent = await repo.getBudget(parentId);
      if (!parent || Number(parent.year_id) !== Number(year.id) || parent.funding_source !== fundingSource) {
        throw new ApiError(400, "Parent budget must be in the same year and funding source");
      }
      const free = round2(num(parent.amount) - (await repo.sumChildren(parentId)));
      if (amount > free) {
        throw new ApiError(400, `This is more than the parent budget has left to give (${money(free)})`);
      }
    }

    const members = await validateMembers({ yearId: year.id, fundingSource, holderId, memberIds: body.member_ids });

    const created = await repo.createBudget({
      yearId: year.id, fundingSource, holderUserId: holderId, parentBudgetId: parentId,
      amount, note: (body.note || "").toString().trim().slice(0, 500), userId: user.id,
    });
    await repo.replaceMembers(created.id, members);
    await log(user.id, "BUDGET_CREATED", created.id, {
      holder: holder.email, funding_source: fundingSource, amount, parent_budget_id: parentId, members: members.length,
    });
    return shapeBudget(await repo.getBudget(created.id));
  },

  async update(user, budgetId, body) {
    assertManage(user);
    const current = await repo.getBudget(budgetId);
    if (!current) throw new ApiError(404, "Budget not found");
    const year = await repo.getActiveYear();
    if (!year || Number(current.year_id) !== Number(year.id)) {
      throw new ApiError(400, "Budgets from previous years are read-only");
    }

    const amount = body.amount === undefined ? num(current.amount) : round2(num(body.amount));
    if (!(amount >= 0)) throw new ApiError(400, "Amount must be zero or more");

    const givenToChildren = await repo.sumChildren(budgetId);
    if (amount < givenToChildren) {
      throw new ApiError(400, `Amount cannot be less than what is already given to budgets under it (${money(givenToChildren)})`);
    }

    let parentId = body.parent_budget_id === undefined
      ? (current.parent_budget_id ? Number(current.parent_budget_id) : null)
      : (body.parent_budget_id ? Number(body.parent_budget_id) : null);

    if (parentId) {
      if (parentId === Number(budgetId)) throw new ApiError(400, "A budget cannot be under itself");
      const all = await repo.listBudgets(year.id, current.funding_source);
      const below = descendantsOf(all, [Number(budgetId)]);
      if (below.has(parentId)) throw new ApiError(400, "A budget cannot be placed under one of its own sub-budgets");
      const parent = all.find((b) => Number(b.id) === parentId);
      if (!parent) throw new ApiError(400, "Parent budget must be in the same year and funding source");
      const free = round2(num(parent.amount) - (await repo.sumChildren(parentId, Number(budgetId))));
      if (amount > free) {
        throw new ApiError(400, `This is more than the parent budget has left to give (${money(free)})`);
      }
    }

    let members = null;
    if (body.member_ids !== undefined) {
      members = await validateMembers({
        yearId: year.id, fundingSource: current.funding_source,
        holderId: current.holder_user_id, memberIds: body.member_ids, budgetId,
      });
    }

    await repo.updateBudget(budgetId, {
      parentBudgetId: parentId,
      amount,
      note: body.note === undefined ? current.note : (body.note || "").toString().trim().slice(0, 500),
      userId: user.id,
    });
    if (members) await repo.replaceMembers(budgetId, members);

    await log(user.id, "BUDGET_UPDATED", Number(budgetId), {
      holder: current.holder_email, funding_source: current.funding_source,
      amount_before: num(current.amount), amount_after: amount,
    });
    return shapeBudget(await repo.getBudget(budgetId));
  },

  async remove(user, budgetId) {
    assertManage(user);
    const current = await repo.getBudget(budgetId);
    if (!current) throw new ApiError(404, "Budget not found");
    const year = await repo.getActiveYear();
    if (!year || Number(current.year_id) !== Number(year.id)) {
      throw new ApiError(400, "Budgets from previous years are read-only");
    }
    if (await repo.countChildren(budgetId)) {
      throw new ApiError(400, "Remove or move the budgets under this one first");
    }
    if (await repo.countCommitments(budgetId)) {
      throw new ApiError(400, "This budget already has requests against it. Change the amount instead of deleting it.");
    }
    await repo.deleteBudget(budgetId);
    await log(user.id, "BUDGET_DELETED", Number(budgetId), {
      holder: current.holder_email, funding_source: current.funding_source, amount: num(current.amount),
    });
    return { ok: true };
  },

  async commitments(user, budgetId) {
    const budgetRow = await repo.getBudget(budgetId);
    if (!budgetRow) throw new ApiError(404, "Budget not found");
    const all = await repo.listBudgets(budgetRow.year_id, budgetRow.funding_source);
    const chain = [budgetRow, ...ancestorsOf(all, budgetId)];
    const isHolderSide = chain.some((b) => Number(b.holder_user_id) === Number(user.id));

    let rows = await repo.listCommitments([Number(budgetId)]);
    if (!canManage(user) && !isHolderSide) {
      const members = await repo.listMembers([Number(budgetId)]);
      const isMember = members.some((m) => Number(m.user_id) === Number(user.id));
      if (!isMember) throw new ApiError(403, "You cannot view this budget");
      rows = rows.filter((r) => Number(r.requester_id) === Number(user.id));
    }
    return rows.map((r) => ({
      id: Number(r.id),
      request_db_id: Number(r.purchase_request_id),
      request_id: r.request_id,
      status: r.status,
      items: r.items,
      requester: { id: Number(r.requester_id), name: r.requester_name, email: r.requester_email },
      estimate: num(r.estimated_amount),
      actual: r.actual_amount === null ? null : num(r.actual_amount),
      pending: r.actual_amount === null ? null : num(r.pending_estimate),
      over_budget_ack: !!r.over_budget_ack,
      released: r.status === "REJECTED" && r.actual_amount === null,
      created_at: r.created_at,
      spent_at: r.spent_at,
    }));
  },

  async mine(user, yearId) {
    const touching = await repo.listBudgetsTouchingUser(user.id);
    const allYears = await repo.listYears();
    const yearIds = new Set(touching.map((t) => Number(t.year_id)));
    const years = allYears.filter((y) => yearIds.has(Number(y.id)));
    const active = allYears.find((y) => y.status === "active");

    let year = null;
    if (yearId) year = years.find((y) => Number(y.id) === Number(yearId)) || null;
    if (!year) year = years.find((y) => Number(y.id) === Number(active?.id)) || years[0] || null;
    if (!year) return { years: [], year: null, budgets: [] };

    const inYear = touching.filter((t) => Number(t.year_id) === Number(year.id));
    const holderIds = inYear.filter((t) => t.kind === "holder").map((t) => Number(t.id));
    const memberIds = inYear.filter((t) => t.kind === "member").map((t) => Number(t.id));

    const all = await repo.listBudgets(year.id);
    const fullIds = descendantsOf(all, holderIds);
    const visible = all.filter((b) => fullIds.has(Number(b.id)) || memberIds.includes(Number(b.id)));
    const budgets = await decorate(visible);

    for (const b of budgets) {
      b.access = fullIds.has(b.id) ? "full" : "member";
      if (b.access === "member") {
        const me = b.members.find((m) => m.id === Number(user.id));
        b.members = me ? [me] : [];
        b.my_usage = me ? { reserved: me.reserved, spent: me.spent, request_count: me.request_count } : null;
      }
    }
    return {
      years,
      year,
      budgets,
      funding_sources: FUNDING_SOURCES.map((key) => ({ key, label: FUNDING_LABELS[key] || key })),
    };
  },

  async reset(user, { reason } = {}) {
    assertManage(user);
    const today = parseDateStr(toDateStr(new Date()));
    const label = await nextYearLabel(today);
    const year = await repo.closeYearAndOpenNext({
      closeOn: toDateStr(addDays(today, -1)),
      startsOn: toDateStr(today),
      label,
      closedBy: user.id,
      reason: (reason || "Manual reset").toString().slice(0, 300),
    });
    await log(user.id, "BUDGET_YEAR_RESET", Number(year.id), { new_year: label, mode: "manual" });
    return year;
  },

  async updateSettings(user, body) {
    assertManage(user);
    const value = String(body.auto_reset_date || "").trim();
    if (value) {
      const m = value.match(/^(\d{2})-(\d{2})$/);
      if (!m) throw new ApiError(400, "Auto-reset date must be in MM-DD format");
      const mm = Number(m[1]);
      const dd = Number(m[2]);
      const probe = new Date(2025, mm - 1, dd);
      if (mm < 1 || mm > 12 || probe.getMonth() !== mm - 1 || probe.getDate() !== dd) {
        throw new ApiError(400, "Choose a valid date (29 February is not allowed)");
      }
    }
    await repo.setSetting("auto_reset_date", value, user.id);
    await log(user.id, "BUDGET_AUTO_RESET_UPDATED", null, { auto_reset_date: value || "off" });
    return this.meta(user);
  },

  async runAutoReset() {
    const mmdd = await repo.getSetting("auto_reset_date");
    if (!mmdd) return null;
    const active = await repo.getActiveYear();
    if (!active) return null;
    const due = nextAutoResetDate(active.starts_on, mmdd);
    const today = parseDateStr(toDateStr(new Date()));
    if (today < due) return null;
    const label = await nextYearLabel(due);
    const year = await repo.closeYearAndOpenNext({
      closeOn: toDateStr(addDays(due, -1)),
      startsOn: toDateStr(due),
      label,
      closedBy: null,
      reason: "Automatic reset",
    });
    await log(null, "BUDGET_YEAR_RESET", Number(year.id), { new_year: label, mode: "automatic" });
    return year;
  },

  async check(user, fundingSource, amount) {
    const source = String(fundingSource || "").toUpperCase();
    if (!FUNDING_SOURCES.includes(source)) return { budget: null };
    const year = await repo.getActiveYear();
    if (!year) return { budget: null };
    const budgetId = await repo.findBudgetForUser(year.id, source, user.id);
    if (!budgetId) return { budget: null };
    const budget = shapeBudget(await repo.getBudget(budgetId));
    const value = round2(num(amount));
    return {
      budget,
      year,
      amount: value,
      over: value > budget.available,
      shortfall: value > budget.available ? round2(value - budget.available) : 0,
    };
  },

  async forRequest(user, requestId) {
    const commitment = await repo.getCommitmentByRequest(requestId);
    if (!commitment) return { budget: null };
    const request = await repo.getRequestBasics(requestId);
    const allowed =
      canManage(user) ||
      hasPerm(user, "APPROVE_REQUESTS") ||
      hasPerm(user, "MPP_VERIFICATION_CHECKS") ||
      Number(request?.requester_id) === Number(user.id);
    if (!allowed) throw new ApiError(403, "You cannot view this request's budget");
    return budgetRequestView(commitment);
  },

  async flags(user, requestIds) {
    const ids = [...new Set(requestIds.map(Number).filter((n) => Number.isInteger(n) && n > 0))].slice(0, 500);
    const rows = await repo.listCommitmentFlags(ids);
    const budgetCache = new Map();
    const result = {};
    for (const c of rows) {
      const bid = Number(c.budget_id);
      if (!budgetCache.has(bid)) {
        const b = await repo.getBudget(bid);
        budgetCache.set(bid, b ? shapeBudget(b) : null);
      }
      const view = await budgetRequestView(c);
      result[Number(c.purchase_request_id)] = {
        over: !!view?.over,
        over_budget_ack: !!c.over_budget_ack,
        funding_source: budgetCache.get(bid)?.funding_source || null,
      };
    }
    return result;
  },

  async precheckSubmission(user, fundingSource, estimate, acknowledged) {
    const result = await this.check(user, fundingSource, estimate);
    if (result.budget && result.over && !acknowledged) {
      throw new ApiError(
        409,
        `BUDGET_EXCEEDED: This request (${money(estimate)}) is more than your available ${result.budget.funding_source} budget (${money(result.budget.available)}).`
      );
    }
    return result;
  },

  async reserveForRequest(user, requestId, fundingSource, acknowledged) {
    try {
      const source = String(fundingSource || "").toUpperCase();
      if (!FUNDING_SOURCES.includes(source)) return null;
      const year = await repo.getActiveYear();
      if (!year) return null;
      const budgetId = await repo.findBudgetForUser(year.id, source, user.id);
      if (!budgetId) return null;
      const estimate = await repo.requestEstimate(requestId);
      const before = shapeBudget(await repo.getBudget(budgetId));
      const over = estimate > before.available;
      const commitment = await repo.createCommitment({
        budgetId, requestId, estimate, overAck: over && !!acknowledged,
      });

      if (over) {
        const request = await repo.getRequestBasics(requestId);
        const notifyIds = [before.holder.id].filter((id) => id !== Number(user.id));
        if (notifyIds.length) {
          await notificationService.notifyUsers(notifyIds, {
            eventType: "BUDGET_OVER_ON_SUBMIT",
            entityId: request?.id || requestId,
            subject: `Request over budget (${request?.request_id || requestId})`,
            message: `${request?.requester_name || "A requester"} submitted ${request?.request_id || "a request"} for ${money(estimate)}, which is more than the available ${source} budget (${money(before.available)}).`,
          });
        }
      }
      return commitment;
    } catch (err) {
      console.error("Budget reservation failed:", err);
      return null;
    }
  },

  async syncRequest(requestId) {
    try {
      const request = await repo.getRequestBasics(requestId);
      if (!request) return;
      const commitment = await repo.getCommitmentByRequest(requestId);
      if (commitment && commitment.actual_amount !== null) return;
      const estimate = await repo.requestEstimate(requestId);

      if (commitment) {
        const budget = await repo.getBudget(commitment.budget_id);
        if (budget && budget.funding_source === request.funding_source) {
          await repo.updateCommitmentEstimate(requestId, estimate);
          return;
        }
        await repo.deleteCommitment(requestId);
      }

      const year = await repo.getActiveYear();
      if (!year || !FUNDING_SOURCES.includes(request.funding_source)) return;
      const budgetId = await repo.findBudgetForUser(year.id, request.funding_source, request.requester_id);
      if (!budgetId) return;
      await repo.createCommitment({ budgetId, requestId, estimate, overAck: false });
    } catch (err) {
      console.error("Budget sync failed:", err);
    }
  },

  async afterActual(commitment) {
    const view = await budgetRequestView(commitment);
    if (!view) return;
    const request = await repo.getRequestBasics(commitment.purchase_request_id);
    const actual = num(commitment.actual_amount);
    const estimate = num(commitment.estimated_amount);
    const overEstimate = actual > estimate;
    const overspent = view.budget.available < 0;
    if (!overEstimate && !overspent) return;

    const parts = [];
    if (overEstimate) parts.push(`the PO amount ${money(actual)} is higher than the estimate ${money(estimate)}`);
    if (overspent) parts.push(`the ${view.budget.funding_source} budget of ${view.budget.holder.name} is now overspent by ${money(-view.budget.available)}`);

    await notificationService.notifyUsers([request?.requester_id, view.budget.holder.id], {
      eventType: "BUDGET_PO_WARNING",
      entityId: commitment.purchase_request_id,
      subject: `Budget warning (${request?.request_id || commitment.purchase_request_id})`,
      message: `For request ${request?.request_id || ""}, ${parts.join(" and ")}.`,
    });
  },

  async jobItemAmounts(jobId) {
    const [pos, items] = await Promise.all([repo.getJobPurchaseOrders(jobId), repo.getJobItemRows(jobId)]);
    const amounts = new Map(items.map((i) => [Number(i.id), 0]));
    if (!items.length) return amounts;
    const itemIds = new Set(items.map((i) => Number(i.id)));
    let unassigned = 0;

    for (const po of pos) {
      const lines = typeof po.items === "string" ? JSON.parse(po.items || "[]") : (po.items || []);
      if (!lines.length) {
        unassigned += num(po.total_amount);
        continue;
      }
      for (const line of lines) {
        const total = num(line.totalPrice ?? line.total_price);
        let target = Number(line.requestItemId ?? line.request_item_id);
        if (!itemIds.has(target)) {
          const name = String(line.itemName || line.item_name || "").trim().toLowerCase();
          const reqId = Number(line.itemId ?? line.purchaseRequestId ?? line.purchase_request_id);
          const match =
            items.find((i) => i.item_name.trim().toLowerCase() === name && Number(i.purchase_request_id) === reqId) ||
            items.find((i) => i.item_name.trim().toLowerCase() === name) ||
            (items.length === 1 ? items[0] : null);
          target = match ? Number(match.id) : null;
        }
        if (target) amounts.set(target, amounts.get(target) + total);
        else unassigned += total;
      }
    }

    if (unassigned > 0) {
      const totalEst = items.reduce((s, i) => s + num(i.estimated_cost), 0);
      for (const i of items) {
        const share = totalEst > 0 ? num(i.estimated_cost) / totalEst : 1 / items.length;
        amounts.set(Number(i.id), amounts.get(Number(i.id)) + unassigned * share);
      }
    }
    return amounts;
  },

  async refreshRequestActual(requestId, jobCache = new Map()) {
    const existing = await repo.getCommitmentByRequest(requestId);
    if (!existing) return null;
    const rows = await repo.getRequestItemsWithJobs(requestId);
    let actual = 0;
    let pending = 0;
    let anyPo = false;
    for (const r of rows) {
      if (r.job_id && r.has_po) {
        const jid = Number(r.job_id);
        if (!jobCache.has(jid)) jobCache.set(jid, await this.jobItemAmounts(jid));
        actual += jobCache.get(jid).get(Number(r.id)) || 0;
        anyPo = true;
      } else {
        pending += num(r.estimated_cost);
      }
    }
    if (!anyPo) return null;
    const updated = await repo.setCommitmentActual(requestId, round2(actual), round2(pending));
    if (updated && pending === 0) await this.afterActual(updated);
    return updated;
  },

  async recordJobPurchaseOrders(jobId) {
    try {
      const items = await repo.getJobItemRows(jobId);
      const requestIds = [...new Set(items.map((i) => Number(i.purchase_request_id)))];
      const cache = new Map();
      for (const rid of requestIds) {
        await this.refreshRequestActual(rid, cache);
      }
    } catch (err) {
      console.error("Budget PO recording failed:", err);
    }
  },

  async recordUrgentPurchaseOrder(requestId, poAmount) {
    try {
      const existing = await repo.getCommitmentByRequest(requestId);
      if (!existing) return;
      const amount = poAmount === null || poAmount === undefined || poAmount === ""
        ? num(existing.estimated_amount)
        : num(poAmount);
      const updated = await repo.setCommitmentActual(requestId, round2(amount), 0);
      if (updated) await this.afterActual(updated);
    } catch (err) {
      console.error("Budget urgent PO recording failed:", err);
    }
  },
};
