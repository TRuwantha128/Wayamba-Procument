export const URGENT_METHOD = "URGENT_SQ";

export const isUrgentRequest = (req) =>
  !!req && (req.procurement_method || req.procurementMethod) === URGENT_METHOD;

export const urgentRowClass = (req, base = "") =>
  [base, isUrgentRequest(req) ? "urgent-row" : ""].filter(Boolean).join(" ") || undefined;

const URGENT_STATUS_LABELS = {
  APPROVED: "Approved — Requester Arranging Supplier",
  URGENT_SUBMITTED: "With Supply Branch — PO Pending",
  URGENT_PO_GENERATED: "PO Generated",
};

export const urgentStatusLabel = (req) =>
  isUrgentRequest(req) ? URGENT_STATUS_LABELS[req.status] || null : null;
