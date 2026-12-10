"use client";

import { useAuth } from "@/client/auth/AuthProvider";
import InAppOnly from "@/client/components/InAppOnly";
import ClerkJobWorkspace from "@/client/pages/ClerkJobWorkspace";

export default function Page() {
  const { user } = useAuth();
  return <InAppOnly><ClerkJobWorkspace user={user} /></InAppOnly>;
}
