"use client";

// Wraps every page, the same job main.jsx did before: hold the signed-in
// user, show "Loading..." until the saved sign-in has been read, keep the
// dialog host mounted, and apply the supplier-only / gate-only app settings.

import { AuthProvider, useAuth } from "@/client/auth/AuthProvider";
import AppBoot from "@/client/auth/AppBoot";
import DialogHost from "@/client/components/DialogHost";

function WaitForSession({ children }) {
  const { loading } = useAuth();
  if (loading) return <div className="loading">Loading...</div>;
  return children;
}

export default function Providers({ children }) {
  return (
    <AuthProvider>
      <AppBoot />
      <WaitForSession>{children}</WaitForSession>
      <DialogHost />
    </AuthProvider>
  );
}
