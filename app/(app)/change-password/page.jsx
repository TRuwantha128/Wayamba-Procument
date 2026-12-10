"use client";

// Reached in two ways, as before:
//   - forced, straight after a password reset: shown on its own, and the
//     person cannot go anywhere else until it is done
//   - chosen from the menu: shown inside the usual layout
// The surrounding layout decides which of the two it is.

import { useAuth } from "@/client/auth/AuthProvider";
import ChangePassword from "@/client/pages/ChangePassword";

export default function Page() {
  const { user, setUser } = useAuth();
  if (!user) return null;
  return <ChangePassword user={user} setUser={setUser} forced={!!user.must_change_password} />;
}
