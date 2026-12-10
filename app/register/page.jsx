"use client";

import { useAuth } from "@/client/auth/AuthProvider";
import Register from "@/client/pages/Register";

export default function Page() {
  const { setUser } = useAuth();
  return <Register setUser={setUser} />;
}
