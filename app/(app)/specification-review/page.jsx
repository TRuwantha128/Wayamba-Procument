"use client";

import { useAuth } from "@/client/auth/AuthProvider";
import SpecificationReview from "@/client/pages/SpecificationReview";

export default function Page() {
  const { user } = useAuth();
  return <SpecificationReview user={user} />;
}
