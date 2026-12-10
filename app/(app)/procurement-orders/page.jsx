"use client";

import { useAuth } from "@/client/auth/AuthProvider";
import ProcurementOrders from "@/client/pages/ProcurementOrders";

export default function Page() {
  const { user } = useAuth();
  return <ProcurementOrders user={user} />;
}
