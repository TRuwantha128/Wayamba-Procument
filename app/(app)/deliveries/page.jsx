"use client";

import { useAuth } from "@/client/auth/AuthProvider";
import MyDeliveries from "@/client/pages/MyDeliveries";

export default function Page() {
  const { user } = useAuth();
  return <MyDeliveries user={user} />;
}
