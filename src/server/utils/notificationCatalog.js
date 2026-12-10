export const CATEGORIES = {
  REQUEST: "request",
  SPECIFICATION: "specification",
  APPROVAL: "approval",
  PROCUREMENT: "procurement",
  TEC: "tec",
  COMMITTEE: "committee",
  ORDER: "order",
  DELIVERY: "delivery",
  BUDGET: "budget",
  URGENT: "urgent",
  GENERAL: "general",
};

const C = CATEGORIES;

export const NOTIFICATION_EVENTS = {
  REQUEST_SUBMITTED:               { category: C.REQUEST,       entity: "REQUEST", areas: ["myRequest", "specReview", "approvals"] },
  REQUEST_RESUBMITTED:             { category: C.SPECIFICATION, entity: "REQUEST", areas: ["specReview"], priority: "high" },
  CLARIFICATION_SUBMITTED:         { category: C.REQUEST,       entity: "REQUEST", areas: ["approvals", "specReview", "myRequest"], priority: "high" },
  SPEC_REVIEWED:                   { category: C.SPECIFICATION, entity: "REQUEST", areas: ["myRequest"], priority: "high" },
  SPEC_FEEDBACK_SUBMITTED:         { category: C.SPECIFICATION, entity: "REQUEST", areas: ["myRequest"], priority: "high" },
  SPEC_APPROVED:                   { category: C.SPECIFICATION, entity: "REQUEST", areas: ["myRequest"] },
  SPEC_CONFIRMED:                  { category: C.SPECIFICATION, entity: "REQUEST", areas: ["myRequest"] },
  SPEC_REWORK_REQUESTED:           { category: C.SPECIFICATION, entity: "REQUEST", areas: ["specReview"], priority: "high" },
  REQUEST_READY_FOR_APPROVAL:      { category: C.APPROVAL,      entity: "REQUEST", areas: ["approvals"], priority: "high" },
  REQUEST_ROUTED_TO_APPROVERS:     { category: C.APPROVAL,      entity: "REQUEST", areas: ["approvals", "myRequest"], priority: "high" },
  APPROVAL_ROUTED:                 { category: C.APPROVAL,      entity: "REQUEST", areas: ["approvals", "myRequest"], priority: "high" },
  APPROVAL_UPDATED:                { category: C.APPROVAL,      entity: "REQUEST", areas: ["myRequest"] },
  REQUEST_APPROVED_FINAL:          { category: C.APPROVAL,      entity: "REQUEST", areas: ["myRequest", "supplyBranch", "approvalHistory"] },
  REQUEST_REJECTED:                { category: C.APPROVAL,      entity: "REQUEST", areas: ["myRequest", "approvalHistory"], priority: "high" },
  REQUEST_COMPLETED:               { category: C.DELIVERY,      entity: "REQUEST", areas: ["myRequest"] },

  SUPPLIER_REGISTRATION_SUBMITTED: { category: C.PROCUREMENT,   entity: null,      areas: ["supplierPortal", "supplyBranch"], priority: "high" },
  SUPPLIER_QUOTATION_SUBMITTED:    { category: C.PROCUREMENT,   entity: "JOB",     areas: ["clerkJob", "supplyBranch"], priority: "high" },
  GATE_PASS_PENDING:               { category: C.DELIVERY,      entity: "PURCHASE_ORDER", areas: ["gatePassApprovals", "supplyBranch"], priority: "high" },
  GATE_PASS_CONFIRMED:             { category: C.DELIVERY,      entity: "PURCHASE_ORDER", areas: ["deliveryDesk"] },
  GATE_PASS_RETURNED:              { category: C.DELIVERY,      entity: "PURCHASE_ORDER", areas: ["deliveryDesk"], priority: "high" },
  SUPPLIER_MESSAGE_REPLY:          { category: C.PROCUREMENT,   entity: null,      areas: ["supplierMessages", "supplyBranch"], priority: "high" },
  JOB_NUMBER_GENERATED:            { category: C.PROCUREMENT,   entity: "JOB",     areas: ["myRequestsInJob", "supplyBranch"] },
  PROCUREMENT_SCHEDULE_SENT_TO_TEC:{ category: C.TEC,           entity: "JOB",     areas: ["tec"], priority: "high" },
  TEC_SCHEDULE_RECEIVED:           { category: C.TEC,           entity: "JOB",     areas: ["tec"], priority: "high" },
  TEC_MEMBER_REGISTERED:           { category: C.TEC,           entity: null,      areas: ["tec"] },
  TEC_DECISIONS_DIFFER:            { category: C.TEC,           entity: "JOB",     areas: ["tec"], priority: "high" },
  TEC_EVALUATION_FINALIZED:        { category: C.TEC,           entity: "JOB",     areas: ["tec"] },
  TEC_DECISION_MADE:               { category: C.TEC,           entity: "JOB",     areas: ["supplyBranch", "clerkJob", "tec"] },

  COMMITTEE_REPORT_PENDING:        { category: C.COMMITTEE,     entity: "JOB",     areas: ["committee"], priority: "high" },
  COMMITTEE_DECISIONS_DIFFER:      { category: C.COMMITTEE,     entity: "JOB",     areas: ["committee"], priority: "high" },
  COMMITTEE_RETURNED:              { category: C.COMMITTEE,     entity: "JOB",     areas: ["supplyBranch", "clerkJob"], priority: "high" },
  COMMITTEE_APPROVED_PURCHASE_ORDER:{ category: C.ORDER,        entity: "JOB",     areas: ["purchaseOrders", "clerkJob", "supplyBranch"], priority: "high" },
  COMMITTEE_APPROVED:              { category: C.COMMITTEE,     entity: "JOB",     areas: ["myRequestsInJob"] },

  PURCHASE_ORDER_GENERATED:        { category: C.ORDER,         entity: "JOB",     areas: ["purchaseOrders", "clerkJob", "supplyBranch"] },
  REPEAT_ORDER_APPROVAL:           { category: C.ORDER,         entity: "JOB",     areas: ["supplyBranch"], priority: "high" },
  REPEAT_ORDER_APPROVED:           { category: C.ORDER,         entity: "JOB",     areas: ["purchaseOrders", "myRequestsInJob", "supplyBranch"] },
  REPEAT_ORDER_REJECTED:           { category: C.ORDER,         entity: "JOB",     areas: ["supplyBranch"] },

  DELIVERY_CONFIRMATION_REQUESTED: { category: C.DELIVERY,      entity: "PURCHASE_ORDER", areas: ["myDelivery"], priority: "high" },
  DELIVERY_CONFIRMED:              { category: C.DELIVERY,      entity: "PURCHASE_ORDER", areas: ["deliveryDesk", "clerkJob"] },
  DELIVERY_ORDER_CLOSED:           { category: C.DELIVERY,      entity: "PURCHASE_ORDER", areas: ["myDelivery", "deliveryDesk"] },
  JOB_COMPLETED:                   { category: C.ORDER,         entity: "JOB",     areas: ["deliveryDesk", "supplyBranch"] },
  ALL_DELIVERIES_ACCEPTED:         { category: C.DELIVERY,      entity: "JOB",     areas: ["deliveryDesk", "clerkJob"] },

  BUDGET_OVER_ON_SUBMIT:           { category: C.BUDGET,        entity: "REQUEST", areas: ["budgets", "myBudget", "approvals"], priority: "high" },
  BUDGET_PO_WARNING:               { category: C.BUDGET,        entity: "REQUEST", areas: ["myRequest", "budgets", "myBudget"], priority: "high" },

  URGENT_SUBMITTED:                { category: C.URGENT,        entity: "REQUEST", areas: ["supplyBranch", "requestPage"], priority: "high" },
  URGENT_RETURNED:                 { category: C.URGENT,        entity: "REQUEST", areas: ["myRequest"], priority: "high" },
  URGENT_ASSIGNED:                 { category: C.URGENT,        entity: "REQUEST", areas: ["requestPage"], priority: "high" },
  URGENT_PO_GENERATED:             { category: C.URGENT,        entity: "REQUEST", areas: ["myRequest"] },
  URGENT_COMPLETED:                { category: C.URGENT,        entity: "REQUEST", areas: ["myRequest"] },

  NEW_PROCUREMENT_REQUEST:         { category: C.PROCUREMENT,   entity: "REQUEST", areas: ["supplyBranch"] },
  REQUEST_APPROVED_FOR_PROCUREMENT:{ category: C.APPROVAL,      entity: "REQUEST", areas: ["myRequest", "supplyBranch"] },
  DELIVERY_LINK_GENERATED:         { category: C.DELIVERY,      entity: "PURCHASE_ORDER", areas: ["deliveryDesk"] },
};

const FALLBACK = { category: C.GENERAL, entity: null, areas: [], priority: "normal" };

export const describeEvent = (eventType) => {
  const found = NOTIFICATION_EVENTS[eventType];
  if (!found) return FALLBACK;
  return { priority: "normal", ...found };
};
