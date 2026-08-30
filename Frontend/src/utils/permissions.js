export const PERM = {
  SUBMIT_REQUESTS:       "SUBMIT_REQUESTS",
  APPROVE_REQUESTS:      "APPROVE_REQUESTS",
  VIEW_REQUESTS:         "VIEW_REQUESTS",
  VIEW_REPORTS:          "VIEW_REPORTS",
  MANAGE_QUOTATIONS:     "MANAGE_QUOTATIONS",
  MANAGE_DELIVERY:       "MANAGE_DELIVERY",
  MANAGE_SPECIFICATIONS: "MANAGE_SPECIFICATIONS",
  VIEW_PROCUREMENT:      "VIEW_PROCUREMENT",
  MANAGE_SUPPLIERS:      "MANAGE_SUPPLIERS",
  TEC_BOARD_ACCESS:      "TEC_BOARD_ACCESS",
  COMMITTEE_ACCESS:      "COMMITTEE_ACCESS",
  MPP_VERIFICATION_CHECKS: "MPP_VERIFICATION_CHECKS",
  VIEW_APPROVAL_HISTORY: "VIEW_APPROVAL_HISTORY",
    VIEW_COMMITTEE_HISTORY: "VIEW_COMMITTEE_HISTORY",

  VIEW_VC_MONITOR:       "VIEW_VC_MONITOR",
  VIEW_OWN_MONITOR:      "VIEW_OWN_MONITOR",
  VIEW_MY_MONITOR:       "VIEW_MY_MONITOR",
  MANAGE_ASSISTANT:      "MANAGE_ASSISTANT",
  MANAGE_TEC_BOARD:      "MANAGE_TEC_BOARD",
    MANAGE_PURCHASE_ORDERS: "MANAGE_PURCHASE_ORDERS",
    VIEW_ALL_PURCHASE_ORDERS: "VIEW_ALL_PURCHASE_ORDERS",

};

export const hasPerm = (user, p) => {
  const permissions = user?.permissions || [];
  return permissions.map((x) => x.toUpperCase()).includes(p.toUpperCase());
};

export const hasWorkQueuePerm = (user) =>
  hasPerm(user, PERM.APPROVE_REQUESTS) ||
  hasPerm(user, PERM.MANAGE_SPECIFICATIONS) ||
  hasPerm(user, PERM.MANAGE_DELIVERY) ||
  hasPerm(user, PERM.VIEW_PROCUREMENT) ||
  hasPerm(user, PERM.MANAGE_QUOTATIONS) ||
  hasPerm(user, PERM.MANAGE_SUPPLIERS);

export const hasMonitorAccess = (user) =>
  hasPerm(user, PERM.VIEW_VC_MONITOR) ||
  hasPerm(user, PERM.VIEW_OWN_MONITOR) ||
  hasPerm(user, PERM.VIEW_MY_MONITOR);

// Returns 'ALL' | 'FACULTY' | 'MINE' — priority: ALL > FACULTY > MINE
export const getMonitorScope = (user) => {
  if (hasPerm(user, PERM.VIEW_VC_MONITOR))  return "ALL";
  if (hasPerm(user, PERM.VIEW_OWN_MONITOR)) return "FACULTY";
  if (hasPerm(user, PERM.VIEW_MY_MONITOR))  return "MINE";
  return null;
};  