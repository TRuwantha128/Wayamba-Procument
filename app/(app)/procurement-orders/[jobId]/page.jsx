"use client";

import { useAuth } from "@/client/auth/AuthProvider";
import InAppOnly from "@/client/components/InAppOnly";
import ProcurementOrderDetail from "@/client/pages/ProcurementOrderDetail";

export default function Page() {
  const { user } = useAuth();
  return <InAppOnly><ProcurementOrderDetail user={user} /></InAppOnly>;
}
