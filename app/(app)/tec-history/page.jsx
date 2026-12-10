"use client";

import { useAuth } from "@/client/auth/AuthProvider";
import TecHistory from "@/client/pages/TecHistory";

export default function Page() {
  const { user } = useAuth();
  return <TecHistory user={user} />;
}
