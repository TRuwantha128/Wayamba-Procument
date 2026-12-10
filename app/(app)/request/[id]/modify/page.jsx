"use client";

import { useAuth } from "@/client/auth/AuthProvider";
import InAppOnly from "@/client/components/InAppOnly";
import RequestModify from "@/client/pages/RequestModify";

export default function Page() {
  const { user } = useAuth();
  return <InAppOnly><RequestModify user={user} /></InAppOnly>;
}
