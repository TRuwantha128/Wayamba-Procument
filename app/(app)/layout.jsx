"use client";

// Everything a signed-in member of staff sees sits inside this frame.
//
// It keeps the three rules App.jsx had:
//   - not signed in            -> go to the login page
//   - must change the password -> only the change-password page is reachable
//   - signed in               -> the page opens inside the usual
//                                navigation / footer layout

import { usePathname } from "next/navigation";
import { Navigate, OutletContext } from "@/client/router";
import { useAuth } from "@/client/auth/AuthProvider";
import Layout from "@/client/components/Layout";

export default function SignedInLayout({ children }) {
  const { user, setUser, loading } = useAuth();
  const pathname = usePathname();

  if (loading) return <div className="loading">Loading...</div>;

  if (!user) return <Navigate to="/login" replace />;

  if (user.must_change_password) {
    // The forced change-password page is shown on its own, without the
    // navigation, exactly as before.
    if (pathname === "/change-password") return children;
    return <Navigate to="/change-password" replace />;
  }

  return (
    <OutletContext.Provider value={children}>
      <Layout user={user} setUser={setUser} />
    </OutletContext.Provider>
  );
}
