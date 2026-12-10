"use client";

import { useAuth } from "@/client/auth/AuthProvider";
import TecMyWork from "@/client/pages/TecMyWork";

export default function Page() {
  const { user } = useAuth();
  return <TecMyWork user={user} />;
}
