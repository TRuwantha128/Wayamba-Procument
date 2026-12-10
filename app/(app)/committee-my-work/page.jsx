"use client";

import { useAuth } from "@/client/auth/AuthProvider";
import CommitteeMyWork from "@/client/pages/CommitteeMyWork";

export default function Page() {
  const { user } = useAuth();
  return <CommitteeMyWork user={user} />;
}
