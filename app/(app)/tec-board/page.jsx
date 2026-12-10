"use client";

import { useAuth } from "@/client/auth/AuthProvider";
import Tecboarddashboard from "@/client/pages/Tecboarddashboard";

export default function Page() {
  const { user } = useAuth();
  return <Tecboarddashboard user={user} />;
}
