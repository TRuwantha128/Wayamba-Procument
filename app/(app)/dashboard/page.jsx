"use client";

// Which page "Dashboard" actually opens, decided exactly as App.jsx did:
//
// - TEC / Committee roles get their dedicated work pages.
// - Roles with a real work queue (approver, spec checker, delivery clerk,
//   supply branch, TEC, committee) see the Dashboard "My Work" view.
// - Plain requesters (SUBMIT_REQUESTS only, no queue) get redirected to
//   "My Requests" instead — there's nothing for them to see on "My Work".

import { Navigate } from "@/client/router";
import { useAuth } from "@/client/auth/AuthProvider";
import { PERM, hasPerm, hasWorkQueuePerm, hasMonitorAccess } from "@/client/utils/permissions";
import Dashboard from "@/client/pages/Dashboard";
import ClerkMyWork from "@/client/pages/ClerkMyWork";

export default function Page() {
  const { user } = useAuth();
  if (!user) return null;

  if (!hasWorkQueuePerm(user)) {
    if (hasPerm(user, PERM.TEC_BOARD_ACCESS)) return <Navigate to="/tec-my-work" replace />;
    if (hasPerm(user, PERM.COMMITTEE_ACCESS)) return <Navigate to="/committee-my-work" replace />;
    if (hasPerm(user, PERM.SUBMIT_REQUESTS)) return <Navigate to="/my-requests" replace />;
    if (hasPerm(user, PERM.MANAGE_PURCHASE_ORDERS)) return <Navigate to="/procurement-orders" replace />;
    if (hasPerm(user, PERM.MANAGE_BUDGETS)) return <Navigate to="/budgets" replace />;
    if (hasPerm(user, PERM.VIEW_REPORTS)) return <Navigate to="/reports" replace />;
    if (hasMonitorAccess(user)) return <Navigate to="/vc/monitor" replace />;
    if (hasPerm(user, PERM.VIEW_APPROVAL_HISTORY)) return <Navigate to="/approval-history" replace />;
    return <Navigate to="/my-requests" replace />;
  }

  if (user.work_queue_type === "DELIVERY") {
    return <ClerkMyWork user={user} />;
  }

  return <Dashboard user={user} />;
}
