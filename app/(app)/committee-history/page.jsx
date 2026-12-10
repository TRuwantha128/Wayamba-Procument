"use client";

import { useAuth } from "@/client/auth/AuthProvider";
import CommitteeHistory from "@/client/pages/CommitteeHistory";

export default function Page() {
  const { user } = useAuth();
  return <CommitteeHistory user={user} />;
}
