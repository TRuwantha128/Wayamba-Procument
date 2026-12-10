"use client";

import { useAuth } from "@/client/auth/AuthProvider";
import InAppOnly from "@/client/components/InAppOnly";
import CommitteeApprovalPage from "@/client/pages/CommitteeApprovalPage";

export default function Page() {
  const { user } = useAuth();
  return <InAppOnly><CommitteeApprovalPage user={user} /></InAppOnly>;
}
