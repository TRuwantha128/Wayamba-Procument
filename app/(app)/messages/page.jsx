"use client";

import { useAuth } from "@/client/auth/AuthProvider";
import Messages from "@/client/pages/Messages";

export default function Page() {
  const { user } = useAuth();
  return <Messages user={user} />;
}
