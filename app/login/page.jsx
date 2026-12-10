"use client";

import { useAuth } from "@/client/auth/AuthProvider";
import Login from "@/client/pages/Login";

export default function Page() {
  const { setUser } = useAuth();
  return <Login setUser={setUser} />;
}
