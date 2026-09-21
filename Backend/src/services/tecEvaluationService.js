import ExcelJS from "exceljs";
import { tecEvaluationRepository as repo } from "../repositories/tecEvaluationRepository.js";
import { tecBoardRepository } from "../repositories/tecBoardRepository.js";
import { committeeReportRepository } from "../repositories/committeeReportRepository.js";
import { userRepository } from "../repositories/userRepository.js";
import { notificationService } from "./notificationService.js";
import { committeeReportService } from "./committeeReportService.js";
import { ApiError } from "../utils/apiError.js";

export const LINE_DECISIONS = ["RECOMMENDED", "REJECTED", "RECALL", "CALL_SAMPLE"];
const REASON_REQUIRED = ["REJECTED", "RECALL", "CALL_SAMPLE"];
const ACTION_DECISIONS = ["RECALL", "CALL_SAMPLE"];
const THRESHOLD_KEY = "committee_major_threshold";
const DEFAULT_THRESHOLD = 10_000_000;

const DECISION_LABEL = {
  RECOMMENDED: "Recommended",
  REJECTED: "Rejected",
  RECALL: "Recall",
  CALL_SAMPLE: "Call Sample",
  NOT_QUOTED: "Not Quoted",
};

const VIEW_PERMS = ["TEC_BOARD_ACCESS", "MANAGE_TEC_BOARD", "VIEW_PROCUREMENT", "MANAGE_QUOTATIONS", "COMMITTEE_ACCESS"];

const perms = (user) => (user?.permissions || []).map((p) => String(p).toUpperCase());
const hasPerm = (user, p) => !!user?.is_admin || perms(user).includes(p);
const lineKey = (requestItemId, supplierId) => `${Number(requestItemId)}_${Number(supplierId)}`;
const num = (v) => {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : 0;
};
const parseJson = (v) => {
  if (!v) return null;
  if (typeof v === "string") {
    try { return JSON.parse(v); } catch { return null; }
  }
  return v;
};
const fmtDate = (d) =>
  d ? new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "—";

const supplyBranchUserIds = async () => {
  try {
    const users = await userRepository.findByPermission("MANAGE_TEC_BOARD", "active");
    return users.map((u) => u.id);
  } catch {
    return [];
  }
};

export const tecEvaluationService = {
  async getThreshold() {
    const row = await repo.getSetting(THRESHOLD_KEY).catch(() => null);
    const value = num(row?.setting_value);
    return { threshold: value > 0 ? value : DEFAULT_THRESHOLD, updatedAt: row?.updated_at || null };
  },

  async setThreshold(user, value) {
    if (!hasPerm(user, "MANAGE_TEC_BOARD")) {
      throw new ApiError(403, "You don't have permission to change the committee threshold");
    }
    const amount = num(value);
    if (amount <= 0) throw new ApiError(400, "Enter a valid amount greater than zero");
    const saved = await repo.setSetting(
      THRESHOLD_KEY,
      amount,
      user.id,
      "Recommended total (Rs.) at or above which the committee report goes to the Major Procurement Committee"
    );
    return { threshold: num(saved.setting_value), updatedAt: saved.updated_at };
  },

  async seedMembers(scheduleId, round) {
    const eligible = await repo.listEligibleMembers();
    await repo.seedScheduleMembers(scheduleId, round, eligible.map((m) => m.id));
    return eligible;
  },

  async ensureMembers(schedule) {
    const round = schedule.round || 1;
    const count = await repo.countScheduleMembers(schedule.id, round);
    if (count === 0) await this.seedMembers(schedule.id, round);
  },

  async buildContext(jobId) {
    const [items, suppliers, prices] = await Promise.all([
      committeeReportRepository.getItemsByJob(jobId),
      repo.getJobSuppliers(jobId),
      repo.getJobItemPrices(jobId),
    ]);

    const priceMap = {};
    for (const p of prices) priceMap[lineKey(p.request_item_id, p.supplier_id)] = p;

    const lines = [];
    for (const item of items) {
      for (const sup of suppliers) {
        const key = lineKey(item.id, sup.supplier_id);
        const p = priceMap[key];
        const unitPrice = num(p?.unit_price);
        const quantity = num(p?.quantity) || num(item.quantity) || 1;
        const vatPercentage = p?.vat_received ? num(p?.vat_percentage) : 0;
        const total = unitPrice * quantity;
        lines.push({
          key,
          requestItemId: Number(item.id),
          itemName: item.item_name,
          supplierId: Number(sup.supplier_id),
          supplierName: sup.name,
          quotationReceived: !!sup.quotation_received,
          unitPrice,
          quantity,
          total,
          vatPercentage,
          totalWithVat: total * (1 + vatPercentage / 100),
          brand: p?.brand || null,
          model: p?.model || null,
          countryOfOrigin: p?.country_of_origin || null,
          evaluable: !!sup.quotation_received && unitPrice > 0,
        });
      }
    }

    for (const item of items) {
      const offers = lines.filter((l) => l.requestItemId === Number(item.id) && l.evaluable);
      const lowest = offers.reduce((m, l) => (m === null || l.total < m ? l.total : m), null);
      offers.forEach((l) => { l.isLowest = lowest !== null && l.total === lowest; });
    }

    return { items, suppliers, lines };
  },

  normalizeDecisions(payload, ctx) {
    const evaluable = new Map(ctx.lines.filter((l) => l.evaluable).map((l) => [l.key, l]));
    const map = {};
    for (const d of Array.isArray(payload) ? payload : []) {
      const key = lineKey(d.requestItemId, d.supplierId);
      if (!evaluable.has(key)) continue;
      const decision = String(d.decision || "").toUpperCase();
      if (!LINE_DECISIONS.includes(decision)) continue;
      map[key] = { decision, remarks: typeof d.remarks === "string" ? d.remarks.trim().slice(0, 1000) : "" };
    }
    return map;
  },

  validateDecisions(map, ctx, { complete }) {
    const errors = [];
    for (const item of ctx.items) {
      const offers = ctx.lines.filter((l) => l.requestItemId === Number(item.id) && l.evaluable);
      const picked = offers.map((l) => ({ line: l, entry: map[l.key] })).filter((x) => x.entry);
      const recommended = picked.filter((x) => x.entry.decision === "RECOMMENDED");
      if (recommended.length > 1) {
        errors.push(`${item.item_name}: only one supplier can be recommended`);
      }
      if (recommended.length === 1) {
        const blocked = picked.filter((x) => ACTION_DECISIONS.includes(x.entry.decision));
        if (blocked.length) {
          errors.push(
            `${item.item_name}: ${recommended[0].line.supplierName} is recommended, so Recall / Call Sample cannot be used for other suppliers`
          );
        }
      }
      if (complete) {
        for (const l of offers) {
          const entry = map[l.key];
          if (!entry) {
            errors.push(`${item.item_name} — ${l.supplierName}: select a decision`);
          } else if (REASON_REQUIRED.includes(entry.decision) && !entry.remarks) {
            errors.push(`${item.item_name} — ${l.supplierName}: give a reason for ${DECISION_LABEL[entry.decision]}`);
          }
        }
      }
    }
    return errors;
  },

  async evaluate(schedule, ctx) {
    const round = schedule.round || 1;
    const members = await repo.getScheduleMembers(schedule.id, round);
    const rows = await repo.getMemberDecisions(schedule.id, round);

    const byMember = {};
    for (const r of rows) {
      const k = String(r.tec_member_id);
      if (!byMember[k]) byMember[k] = {};
      byMember[k][lineKey(r.request_item_id, r.supplier_id)] = {
        decision: r.decision,
        remarks: r.remarks || "",
      };
    }

    const eligible = members.filter((m) => m.eligible);
    const submitted = eligible.filter((m) => m.state === "SUBMITTED");
    const allSubmitted = eligible.length > 0 && submitted.length === eligible.length;

    const consensus = {};
    const conflicts = [];
    for (const l of ctx.lines.filter((x) => x.evaluable)) {
      const values = submitted.map((m) => byMember[String(m.tec_member_id)]?.[l.key]?.decision || null);
      const unique = [...new Set(values)];
      const agreed = allSubmitted && unique.length === 1 && unique[0] !== null;
      consensus[l.key] = { agreed, decision: agreed ? unique[0] : null, votes: values.filter(Boolean).length };
      if (allSubmitted && !agreed) conflicts.push(l.key);
    }

    return { round, members, eligible, submitted, allSubmitted, byMember, consensus, conflicts };
  },

  async loadSchedule(scheduleId) {
    const schedule = await repo.getScheduleWithJob(scheduleId);
    if (!schedule) throw new ApiError(404, "TEC schedule not found");
    await this.ensureMembers(schedule);
    return schedule;
  },

  async requireAssignedMember(user, schedule) {
    const member = await tecBoardRepository.findMemberByUserId(user.id);
    if (!member || (member.member_type && member.member_type !== "TEC_BOARD")) {
      throw new ApiError(403, "Only TEC Board members can evaluate schedules");
    }
    const members = await repo.getScheduleMembers(schedule.id, schedule.round || 1);
    const mine = members.find((m) => Number(m.tec_member_id) === Number(member.id));
    if (!mine) throw new ApiError(403, "You are not on the evaluation panel for this schedule");
    if (!mine.eligible) throw new ApiError(403, "Your TEC membership is not active");
    return { member, mine };
  },

  async getEvaluation(user, scheduleId) {
    const schedule = await this.loadSchedule(scheduleId);
    const member = await tecBoardRepository.findMemberByUserId(user.id);
    const canView = VIEW_PERMS.some((p) => hasPerm(user, p)) || Number(schedule.assigned_clerk_id) === Number(user.id);
    if (!canView && !member) throw new ApiError(403, "You don't have access to this evaluation");

    const ctx = await this.buildContext(schedule.job_id);
    const ev = await this.evaluate(schedule, ctx);
    const meRow = member ? ev.members.find((m) => Number(m.tec_member_id) === Number(member.id)) : null;

    if (meRow) await repo.markScheduleNotificationsRead(schedule.id, member.id).catch(() => {});

    let previous = null;
    if (meRow && (schedule.round || 1) > 1 && meRow.state === "NOT_STARTED") {
      const prevRows = await repo.getMemberDecisions(schedule.id, (schedule.round || 1) - 1);
      previous = {};
      for (const r of prevRows.filter((x) => Number(x.tec_member_id) === Number(member.id))) {
        previous[lineKey(r.request_item_id, r.supplier_id)] = { decision: r.decision, remarks: r.remarks || "" };
      }
    }

    const report = await repo.getLatestCommitteeReport(schedule.id).catch(() => null);
    const reportData = parseJson(report?.report_data);
    const { threshold } = await this.getThreshold();

    const finalized = schedule.tec_decision_status !== "PENDING";
    let consensus = ev.consensus;
    let conflicts = ev.conflicts;
    let outcome = parseJson(schedule.outcome);
    if (finalized) {
      const finals = await repo.getFinalItemDecisions(schedule.id).catch(() => []);
      const finalMap = {};
      finals.forEach((f) => { finalMap[lineKey(f.request_item_id, f.supplier_id)] = f.decision; });
      consensus = {};
      for (const l of ctx.lines.filter((x) => x.evaluable)) {
        const decision = finalMap[l.key] || ev.consensus[l.key]?.decision || null;
        consensus[l.key] = { agreed: !!decision, decision, votes: ev.consensus[l.key]?.votes || 0 };
      }
      conflicts = [];
      if (!outcome) {
        const recommended = ctx.lines.filter((l) => consensus[l.key]?.decision === "RECOMMENDED");
        const recTotal = recommended.reduce((sum, l) => sum + l.total, 0);
        outcome = {
          result: schedule.tec_decision_status,
          legacy: true,
          recommended: recommended.map((l) => ({
            requestItemId: l.requestItemId,
            itemName: l.itemName,
            supplierId: l.supplierId,
            supplierName: l.supplierName,
            total: l.total,
          })),
          actions: ctx.lines
            .filter((l) => ACTION_DECISIONS.includes(consensus[l.key]?.decision))
            .map((l) => ({
              requestItemId: l.requestItemId,
              itemName: l.itemName,
              supplierId: l.supplierId,
              supplierName: l.supplierName,
              decision: consensus[l.key].decision,
            })),
          notAwarded: ctx.items
            .filter((i) => !recommended.some((r) => r.requestItemId === Number(i.id)))
            .map((i) => i.item_name),
          totalRecommended: recTotal || num(reportData?.totalAmountJob),
        };
      }
    }

    return {
      schedule: {
        id: schedule.id,
        jobId: schedule.job_id,
        jobNumber: schedule.job_number,
        procurementMethod: schedule.procurement_method,
        status: schedule.tec_decision_status,
        round: schedule.round || 1,
        sentAt: schedule.schedule_sent_at,
        sentBy: schedule.sent_by_name,
        decidedAt: schedule.decided_at,
        notes: schedule.tec_decision_notes,
        outcome,
      },
      items: ctx.items.map((i) => ({
        id: Number(i.id),
        name: i.item_name,
        description: i.item_description,
        quantity: i.quantity,
        requestId: i.request_id,
      })),
      suppliers: ctx.suppliers.map((s) => ({
        id: Number(s.supplier_id),
        name: s.name,
        email: s.email,
        received: !!s.quotation_received,
        total: num(s.quoted_price),
      })),
      lines: ctx.lines,
      members: ev.members.map((m) => {
        const isMe = !!meRow && Number(m.tec_member_id) === Number(meRow.tec_member_id);
        const visible = m.state === "SUBMITTED" || isMe;
        return {
          memberId: Number(m.tec_member_id),
          name: m.full_name,
          designation: m.designation,
          department: m.department,
          state: m.state,
          submittedAt: m.submitted_at,
          remarks: visible ? m.remarks : null,
          eligible: !!m.eligible,
          isMe,
          decisions: visible ? ev.byMember[String(m.tec_member_id)] || {} : {},
        };
      }),
      me: meRow
        ? {
            memberId: Number(meRow.tec_member_id),
            state: meRow.state,
            remarks: meRow.remarks || "",
            decisions: ev.byMember[String(meRow.tec_member_id)] || {},
            previous,
          }
        : null,
      progress: {
        assigned: ev.eligible.length,
        submitted: ev.submitted.length,
        allSubmitted: ev.allSubmitted,
      },
      consensus,
      conflicts,
      canEdit: !!meRow && meRow.eligible && schedule.tec_decision_status === "PENDING",
      committeeThreshold: threshold,
      committeeReport: report
        ? {
            id: report.id,
            generatedAt: report.generated_at,
            committeeType: report.committee_type || reportData?.committeeType || null,
            status: report.status || "PENDING",
            decision: report.decision || null,
            totalAmount: num(reportData?.totalAmountJob),
          }
        : null,
    };
  },

  async saveDraft(user, scheduleId, body = {}) {
    const schedule = await this.loadSchedule(scheduleId);
    if (schedule.tec_decision_status !== "PENDING") throw new ApiError(400, "This evaluation is already closed");
    const { member, mine } = await this.requireAssignedMember(user, schedule);
    if (mine.state === "SUBMITTED") {
      throw new ApiError(400, "Your evaluation is already submitted. Choose Revise to change it.");
    }
    const ctx = await this.buildContext(schedule.job_id);
    const map = this.normalizeDecisions(body.decisions, ctx);
    const errors = this.validateDecisions(map, ctx, { complete: false });
    if (errors.length) throw new ApiError(400, errors.join(" • "));

    await repo.replaceMemberDecisions(schedule.id, member.id, schedule.round || 1, this.toRows(map));
    await repo.setMemberState(schedule.id, member.id, schedule.round || 1, {
      state: "DRAFT",
      remarks: typeof body.remarks === "string" ? body.remarks.trim() : mine.remarks,
    });
    return this.getEvaluation(user, scheduleId);
  },

  async submit(user, scheduleId, body = {}) {
    const schedule = await this.loadSchedule(scheduleId);
    if (schedule.tec_decision_status !== "PENDING") throw new ApiError(400, "This evaluation is already closed");
    const { member } = await this.requireAssignedMember(user, schedule);
    const ctx = await this.buildContext(schedule.job_id);
    if (!ctx.lines.some((l) => l.evaluable)) {
      throw new ApiError(400, "No priced quotations are available to evaluate. Ask Supply Branch to update the schedule.");
    }
    const map = this.normalizeDecisions(body.decisions, ctx);
    const errors = this.validateDecisions(map, ctx, { complete: true });
    if (errors.length) throw new ApiError(400, errors.join(" • "));

    const round = schedule.round || 1;
    await repo.replaceMemberDecisions(schedule.id, member.id, round, this.toRows(map));
    await repo.setMemberState(schedule.id, member.id, round, {
      state: "SUBMITTED",
      remarks: typeof body.remarks === "string" ? body.remarks.trim() : null,
    });

    await this.finalizeIfReady(schedule.id, user, { notifyConflict: true });
    return this.getEvaluation(user, scheduleId);
  },

  async reopen(user, scheduleId) {
    const schedule = await this.loadSchedule(scheduleId);
    if (schedule.tec_decision_status !== "PENDING") {
      throw new ApiError(400, "This evaluation is already finalized and cannot be revised");
    }
    const { member, mine } = await this.requireAssignedMember(user, schedule);
    if (mine.state !== "SUBMITTED") return this.getEvaluation(user, scheduleId);
    await repo.setMemberState(schedule.id, member.id, schedule.round || 1, { state: "DRAFT", remarks: mine.remarks });
    return this.getEvaluation(user, scheduleId);
  },

  toRows(map) {
    return Object.entries(map).map(([key, v]) => {
      const [requestItemId, supplierId] = key.split("_").map(Number);
      return { requestItemId, supplierId, decision: v.decision, remarks: v.remarks };
    });
  },

  async finalizeIfReady(scheduleId, actingUser, { notifyConflict = false } = {}) {
    const schedule = await repo.getScheduleWithJob(scheduleId);
    if (!schedule || schedule.tec_decision_status !== "PENDING") return null;
    const ctx = await this.buildContext(schedule.job_id);
    const ev = await this.evaluate(schedule, ctx);
    if (!ev.allSubmitted) return null;

    if (ev.conflicts.length) {
      if (notifyConflict) {
        await notificationService.notifyUsers(ev.eligible.map((m) => m.user_id), {
          eventType: "TEC_DECISIONS_DIFFER",
          entityId: schedule.job_id,
          subject: `TEC decisions differ — ${schedule.job_number}`,
          message: `All TEC members have submitted for job ${schedule.job_number}, but decisions differ on ${ev.conflicts.length} line(s). Open the evaluation, compare the member decisions and revise so the panel agrees.`,
        });
      }
      return null;
    }

    const nameOf = {};
    ev.members.forEach((m) => { nameOf[String(m.tec_member_id)] = m.full_name; });

    const finalRows = [];
    for (const l of ctx.lines) {
      if (l.evaluable) {
        const decision = ev.consensus[l.key].decision;
        const remarks = ev.submitted
          .map((m) => {
            const r = ev.byMember[String(m.tec_member_id)]?.[l.key]?.remarks;
            return r ? `${nameOf[String(m.tec_member_id)]}: ${r}` : null;
          })
          .filter(Boolean)
          .join("; ");
        finalRows.push({ ...l, decision, remarks });
      } else {
        finalRows.push({
          ...l,
          decision: "NOT_QUOTED",
          remarks: l.quotationReceived ? "No price quoted for this item" : "Quotation not received",
        });
      }
    }

    const recommended = finalRows.filter((r) => r.decision === "RECOMMENDED");
    const actions = finalRows.filter((r) => ACTION_DECISIONS.includes(r.decision));
    const notAwarded = ctx.items
      .filter((i) => !recommended.some((r) => r.requestItemId === Number(i.id)))
      .map((i) => i.item_name);

    const status = actions.length ? "RETURNED" : recommended.length ? "APPROVED" : "REJECTED";
    const totalRecommended = recommended.reduce((s, r) => s + r.total, 0);
    const { threshold } = await this.getThreshold();

    const outcome = {
      result: status,
      round: schedule.round || 1,
      finalizedAt: new Date().toISOString(),
      recommended: recommended.map((r) => ({
        requestItemId: r.requestItemId,
        itemName: r.itemName,
        supplierId: r.supplierId,
        supplierName: r.supplierName,
        total: r.total,
      })),
      actions: actions.map((r) => ({
        requestItemId: r.requestItemId,
        itemName: r.itemName,
        supplierId: r.supplierId,
        supplierName: r.supplierName,
        decision: r.decision,
        remarks: r.remarks,
      })),
      notAwarded,
      totalRecommended,
      committeeType: status === "APPROVED" ? (totalRecommended >= threshold ? "MAJOR" : "MINOR") : null,
    };

    const notes = ev.submitted
      .filter((m) => m.remarks)
      .map((m) => `${m.full_name}: ${m.remarks}`)
      .join("\n");

    await repo.replaceFinalItemDecisions(schedule.id, finalRows.filter((r) => r.quotationReceived));
    const updated = await repo.finalizeSchedule(schedule.id, {
      status,
      notes,
      decidedBy: actingUser?.id,
      outcome,
    });
    if (!updated) return null;

    if (status === "APPROVED") {
      try {
        const report = await committeeReportService.generateCommitteeReport(actingUser, schedule.id);
        outcome.committeeType = report.committeeType;
        outcome.reportId = report.id;
      } catch (err) {
        outcome.reportError = err?.message || "Committee report could not be generated";
      }
      await repo.updateOutcome(schedule.id, outcome);
    }

    const officeIds = [
      schedule.schedule_sent_by,
      schedule.assigned_clerk_id,
      ...(await supplyBranchUserIds()),
    ];

    const lineText = (r) => `${r.itemName} — ${r.supplierName} (${DECISION_LABEL[r.decision]}${r.remarks ? `: ${r.remarks}` : ""})`;

    if (status === "APPROVED") {
      await notificationService.notifyUsers(officeIds, {
        eventType: "TEC_DECISION_MADE",
        entityId: schedule.job_id,
        subject: `TEC evaluation complete — ${schedule.job_number}`,
        message: outcome.reportError
          ? `The TEC Board agreed on job ${schedule.job_number} (recommended total Rs. ${totalRecommended.toFixed(2)}), but the committee report could not be generated: ${outcome.reportError}`
          : `The TEC Board agreed on job ${schedule.job_number}. Recommended total Rs. ${totalRecommended.toFixed(2)}. The committee report was generated and sent to the ${outcome.committeeType} Committee.`,
      });
    } else if (status === "RETURNED") {
      await notificationService.notifyUsers(officeIds, {
        eventType: "TEC_DECISION_MADE",
        entityId: schedule.job_id,
        subject: `TEC returned the schedule for action — ${schedule.job_number}`,
        message: `The TEC Board needs action before it can recommend job ${schedule.job_number}: ${actions.map(lineText).join("; ")}. Update the price schedule and resubmit it to the TEC Board.`,
      });
    } else {
      await notificationService.notifyUsers(officeIds, {
        eventType: "TEC_DECISION_MADE",
        entityId: schedule.job_id,
        subject: `TEC rejected all quotations — ${schedule.job_number}`,
        message: `The TEC Board did not recommend any supplier for job ${schedule.job_number}. Call fresh quotations and resubmit the schedule.`,
      });
    }

    await notificationService.notifyUsers(ev.eligible.map((m) => m.user_id), {
      eventType: "TEC_EVALUATION_FINALIZED",
      entityId: schedule.job_id,
      subject: `TEC evaluation finalized — ${schedule.job_number}`,
      message: `All TEC members agreed on job ${schedule.job_number}. Result: ${
        status === "APPROVED" ? "Recommended" : status === "RETURNED" ? "Returned for recall / sample" : "All quotations rejected"
      }.`,
    });

    return { status, outcome };
  },

  async reevaluateOpenSchedules(actingUser) {
    const ids = await repo.listPendingScheduleIds();
    for (const id of ids) {
      try {
        await this.finalizeIfReady(id, actingUser);
      } catch (err) {
        console.error(`TEC re-evaluation failed for schedule ${id}:`, err?.message);
      }
    }
  },

  async startRound(existing, user) {
    const updated = await repo.startNewRound(existing.id, user.id);
    await this.seedMembers(updated.id, updated.round);
    return updated;
  },

  async listMine(user) {
    const member = await tecBoardRepository.findMemberByUserId(user.id);
    if (!member) return [];
    const rows = await repo.listMemberSchedules(member.id);

    const result = [];
    for (const r of rows) {
      let conflictCount = 0;
      if (r.tec_decision_status === "PENDING" && r.assigned_count > 0 && r.submitted_count === r.assigned_count) {
        const schedule = await repo.getScheduleWithJob(r.id);
        const ctx = await this.buildContext(schedule.job_id);
        const ev = await this.evaluate(schedule, ctx);
        conflictCount = ev.conflicts.length;
      }
      const outcome = parseJson(r.outcome);
      result.push({
        scheduleId: r.id,
        jobId: r.job_id,
        jobNumber: r.job_number,
        procurementMethod: r.procurement_method,
        sentBy: r.sent_by_name,
        sentAt: r.schedule_sent_at,
        round: r.round || 1,
        status: r.tec_decision_status,
        decidedAt: r.decided_at,
        myState: r.my_state,
        mySubmittedAt: r.my_submitted_at,
        assignedCount: r.assigned_count,
        submittedCount: r.submitted_count,
        itemCount: r.item_count,
        quoteCount: r.quote_count,
        notifId: r.notif_id,
        unread: !!r.unread,
        conflictCount,
        needsMyAction:
          r.tec_decision_status === "PENDING" && (r.my_state !== "SUBMITTED" || conflictCount > 0),
        outcome,
        committee: r.report_id
          ? { reportId: r.report_id, type: r.committee_type, status: r.committee_status, generatedAt: r.report_generated_at }
          : null,
      });
    }
    return result;
  },

  async queue(user) {
    const list = await this.listMine(user);
    return list.filter((s) => s.status === "PENDING");
  },

  async history(user) {
    const list = await this.listMine(user);
    return list.filter((s) => s.status !== "PENDING");
  },

  async pendingCount(user) {
    const list = await this.queue(user);
    return list.filter((s) => s.needsMyAction).length;
  },

  async buildTecReport(user, scheduleId) {
    const data = await this.getEvaluation(user, scheduleId);
    const s = data.schedule;
    const submittedMembers = data.members.filter((m) => m.state === "SUBMITTED");
    const finalDecision = (key) => {
      const c = data.consensus[key];
      if (c?.agreed) return c.decision;
      return null;
    };

    const wb = new ExcelJS.Workbook();
    const sheet = wb.addWorksheet("TEC Report");
    const FONT = "Times New Roman";
    const thin = { style: "thin" };
    const box = { top: thin, left: thin, bottom: thin, right: thin };
    const memberCols = Math.max(1, data.members.length);
    const lastCol = Math.max(9, 7 + memberCols);

    sheet.pageSetup = {
      orientation: "landscape",
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: { left: 0.3, right: 0.3, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 },
    };
    sheet.columns = [
      { width: 6 }, { width: 26 }, { width: 24 }, { width: 22 }, { width: 14 }, { width: 8 }, { width: 16 },
      ...Array.from({ length: lastCol - 7 }, () => ({ width: 18 })),
    ];

    const colLetter = (n) => {
      let s2 = "";
      while (n > 0) { const m = (n - 1) % 26; s2 = String.fromCharCode(65 + m) + s2; n = Math.floor((n - 1) / 26); }
      return s2;
    };
    const L = colLetter(lastCol);
    let r = 1;
    const title = (text, size = 13, bold = true) => {
      sheet.mergeCells(`A${r}:${L}${r}`);
      const c = sheet.getCell(`A${r}`);
      c.value = text;
      c.font = { name: FONT, size, bold };
      c.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
      r++;
    };
    const label = (k, v) => {
      sheet.mergeCells(`A${r}:B${r}`);
      sheet.getCell(`A${r}`).value = k;
      sheet.getCell(`A${r}`).font = { name: FONT, bold: true, size: 11 };
      sheet.mergeCells(`C${r}:${L}${r}`);
      sheet.getCell(`C${r}`).value = v;
      sheet.getCell(`C${r}`).font = { name: FONT, size: 11 };
      r++;
    };
    const header = (cols) => {
      cols.forEach((h, i) => {
        const c = sheet.getCell(r, i + 1);
        c.value = h;
        c.font = { name: FONT, bold: true, size: 10 };
        c.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
        c.border = box;
        c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE8EEF7" } };
      });
      sheet.getRow(r).height = 30;
      r++;
    };
    const row = (vals, numeric = []) => {
      vals.forEach((v, i) => {
        const c = sheet.getCell(r, i + 1);
        c.value = v;
        c.font = { name: FONT, size: 10 };
        c.border = box;
        c.alignment = { vertical: "middle", wrapText: true, horizontal: numeric.includes(i) ? "right" : "left" };
        if (numeric.includes(i) && typeof v === "number") c.numFmt = "#,##0.00";
      });
      r++;
    };

    title("WAYAMBA UNIVERSITY OF SRI LANKA", 14);
    title("TECHNICAL EVALUATION COMMITTEE REPORT", 13);
    r++;
    label("TEC Report No", `TEC/${s.jobNumber}${s.round > 1 ? `/R${s.round}` : ""}`);
    label("File No", s.jobNumber);
    label("Procurement Method", s.procurementMethod || "—");
    label("Schedule received", `${fmtDate(s.sentAt)}${s.sentBy ? ` from ${s.sentBy}` : ""}`);
    label("Evaluation status", s.status === "PENDING" ? "In progress" : `${s.status} on ${fmtDate(s.decidedAt)}`);
    label(
      "Quotations",
      `${data.suppliers.length} supplier(s) invited, ${data.suppliers.filter((x) => x.received).length} responded`
    );
    r++;

    title("1. Items evaluated", 11);
    header(["No", "Item", "Description", "Request", "", "Qty", ""]);
    data.items.forEach((it, i) => row([i + 1, it.name, it.description || "", it.requestId || "", "", it.quantity, ""]));
    r++;

    title("2. Evaluation of quotations and TEC decision", 11);
    header(["No", "Item", "Supplier", "Brand / Model / Origin", "Unit Price (Rs.)", "Qty", "Total (Rs.)", "TEC Decision", "Remarks"]);
    let n = 1;
    for (const l of data.lines.filter((x) => x.quotationReceived)) {
      const dec = l.evaluable ? finalDecision(l.key) : "NOT_QUOTED";
      const remarks = l.evaluable
        ? submittedMembers
            .map((m) => (m.decisions[l.key]?.remarks ? `${m.name}: ${m.decisions[l.key].remarks}` : null))
            .filter(Boolean)
            .join("; ")
        : "No price quoted";
      row(
        [
          n++,
          l.itemName,
          l.supplierName,
          [l.brand, l.model, l.countryOfOrigin].filter(Boolean).join(" / ") || "—",
          l.evaluable ? l.unitPrice : "—",
          l.quantity,
          l.evaluable ? l.total : "—",
          dec ? DECISION_LABEL[dec] || dec : "Pending agreement",
          remarks,
        ],
        [4, 6]
      );
    }
    r++;

    title("3. Individual member decisions", 11);
    header(["No", "Item", "Supplier", ...data.members.map((m) => m.name)]);
    n = 1;
    for (const l of data.lines.filter((x) => x.evaluable)) {
      row([
        n++,
        l.itemName,
        l.supplierName,
        ...data.members.map((m) =>
          m.state === "SUBMITTED" ? DECISION_LABEL[m.decisions[l.key]?.decision] || "—" : "Not submitted"
        ),
      ]);
    }
    r++;

    title("4. Recommendation", 11);
    header(["No", "Item", "Recommended Supplier", "", "", "", "Total (Rs.)"]);
    let grand = 0;
    n = 1;
    for (const it of data.items) {
      const rec = data.lines.find(
        (l) => l.requestItemId === it.id && l.evaluable && finalDecision(l.key) === "RECOMMENDED"
      );
      if (rec) grand += rec.total;
      row([n++, it.name, rec ? rec.supplierName : "Not recommended", "", "", "", rec ? rec.total : "—"], [6]);
    }
    row(["", "Grand Total", "", "", "", "", grand], [6]);
    r++;
    label(
      "Committee route",
      grand > 0
        ? `${grand >= data.committeeThreshold ? "Major" : "Minor"} Procurement Committee (threshold Rs. ${data.committeeThreshold.toLocaleString("en-LK")})`
        : "—"
    );
    const overall = data.members.filter((m) => m.remarks).map((m) => `${m.name}: ${m.remarks}`).join("\n");
    if (overall) label("General remarks", overall);
    r += 2;

    title("5. Certification by TEC members", 11);
    header(["No", "Name", "Designation", "Department", "Submitted on", "", "Signature"]);
    data.members.forEach((m, i) =>
      row([i + 1, m.name, m.designation || "", m.department || "", m.submittedAt ? fmtDate(m.submittedAt) : "—", "", ""])
    );

    const filename = `TEC-Report-${String(s.jobNumber).replace(/[^\w-]+/g, "_")}.xlsx`;
    return { workbook: wb, filename };
  },
};
