"use client";

// Any address that is not a page of the system opens the dashboard, which is
// what the old router did with its catch-all route.

import { Navigate } from "@/client/router";

export default function Page() {
  return <Navigate to="/dashboard" replace />;
}
