"use client";

import { useAuth } from "@/client/auth/AuthProvider";
import ApprovalDashboard from "@/client/pages/ApprovalDashboard";

export default function Page() {
  const { user } = useAuth();
  return <ApprovalDashboard user={user} />;
}
