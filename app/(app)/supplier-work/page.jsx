"use client";

import { useAuth } from "@/client/auth/AuthProvider";
import SupplierWork from "@/client/pages/SupplierWork";

export default function Page() {
  const { user } = useAuth();
  return <SupplierWork user={user} />;
}
