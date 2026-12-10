"use client";

import { Navigate } from "@/client/router";
import { useAuth } from "@/client/auth/AuthProvider";
import { PERM, hasPerm } from "@/client/utils/permissions";
import Budgets from "@/client/pages/Budgets";

export default function Page() {
  const { user } = useAuth();
  if (!user) return null;
  return hasPerm(user, PERM.MANAGE_BUDGETS) ? <Budgets /> : <Navigate to="/dashboard" replace />;
}
