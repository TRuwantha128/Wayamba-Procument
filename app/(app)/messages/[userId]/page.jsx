"use client";

import { useAuth } from "@/client/auth/AuthProvider";
import InAppOnly from "@/client/components/InAppOnly";
import Messages from "@/client/pages/Messages";

export default function Page() {
  const { user } = useAuth();
  return <InAppOnly><Messages user={user} /></InAppOnly>;
}
