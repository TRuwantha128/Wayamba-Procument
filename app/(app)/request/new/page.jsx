"use client";

import { useAuth } from "@/client/auth/AuthProvider";
import RequestSubmission from "@/client/pages/RequestSubmission";

export default function Page() {
  const { user } = useAuth();
  return <RequestSubmission user={user} />;
}
