"use client";

import { useAuth } from "@/client/auth/AuthProvider";
import Dashboard from "@/client/pages/Dashboard";

export default function Page() {
  const { user } = useAuth();
  return <Dashboard user={user} forceEndpoint="/requests/mine" />;
}
