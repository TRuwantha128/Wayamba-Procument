"use client";

import { useAuth } from "@/client/auth/AuthProvider";
import InAppOnly from "@/client/components/InAppOnly";
import ProcurementOrderDelivery from "@/client/pages/ProcurementOrderDelivery";

export default function Page() {
  const { user } = useAuth();
  return <InAppOnly><ProcurementOrderDelivery user={user} /></InAppOnly>;
}
