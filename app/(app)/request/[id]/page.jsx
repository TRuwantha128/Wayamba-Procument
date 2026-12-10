"use client";

import { useAuth } from "@/client/auth/AuthProvider";
import InAppOnly from "@/client/components/InAppOnly";
import RequestDetails from "@/client/pages/RequestDetails";

export default function Page() {
  const { user } = useAuth();
  return <InAppOnly><RequestDetails user={user} /></InAppOnly>;
}
