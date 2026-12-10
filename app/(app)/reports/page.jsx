"use client";

import { useAuth } from "@/client/auth/AuthProvider";
import Reports from "@/client/pages/Reports";

export default function Page() {
  const { user } = useAuth();
  return <Reports user={user} />;
}
