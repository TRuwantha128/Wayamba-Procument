"use client";

import { Navigate } from "@/client/router";
import { useAuth } from "@/client/auth/AuthProvider";
import { hasMonitorAccess } from "@/client/utils/permissions";
import VCMonitor from "@/client/pages/Vcmonitor";

export default function Page() {
  const { user } = useAuth();
  if (!user) return null;
  return hasMonitorAccess(user) ? <VCMonitor user={user} /> : <Navigate to="/dashboard" replace />;
}
