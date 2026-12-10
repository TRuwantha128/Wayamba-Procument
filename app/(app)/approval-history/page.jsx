"use client";

import { useAuth } from "@/client/auth/AuthProvider";
import ApprovalHistory from "@/client/pages/ApprovalHistory";

export default function Page() {
  const { user } = useAuth();
  return <ApprovalHistory user={user} />;
}
