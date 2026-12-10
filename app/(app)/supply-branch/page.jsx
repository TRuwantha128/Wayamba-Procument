"use client";

import { useAuth } from "@/client/auth/AuthProvider";
import SupplyBranchDashboard from "@/client/pages/SupplyBranchDashboard";

export default function Page() {
  const { user } = useAuth();
  return <SupplyBranchDashboard user={user} />;
}
