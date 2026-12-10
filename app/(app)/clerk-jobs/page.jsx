"use client";

import { useAuth } from "@/client/auth/AuthProvider";
import ClerkJobDashboard from "@/client/pages/ClerkJobDashboard";

export default function Page() {
  const { user } = useAuth();
  return <ClerkJobDashboard user={user} />;
}
