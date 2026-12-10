"use client";

// The start-up settings main.jsx used to apply.
//
// Security app build (gate phones): only the gate security pages.
// Supplier-only build (supplier website and the Android / iPhone app): only the supplier portal.
// Staff build with NEXT_PUBLIC_SUPPLIER_SITE_URL: supplier pages open on the supplier website.

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";

const supplierSite = String(process.env.NEXT_PUBLIC_SUPPLIER_SITE_URL || "").replace(/\/+$/, "");
const isSecurityApp = process.env.NEXT_PUBLIC_SECURITY_APP === "1";
const isSupplierApp = process.env.NEXT_PUBLIC_SUPPLIER_APP === "1";

export default function AppBoot() {
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (isSecurityApp) {
      document.title = "Gate Security | Wayamba University of Sri Lanka";
      if (!window.location.pathname.startsWith("/security")) router.replace("/security");
      return;
    }

    if (isSupplierApp) {
      document.title = "Supplier Portal | Wayamba University of Sri Lanka";
      if (!window.location.pathname.startsWith("/supplier")) router.replace("/supplier");
      return;
    }

    if (
      supplierSite &&
      window.location.pathname.startsWith("/supplier") &&
      !supplierSite.startsWith(window.location.origin)
    ) {
      window.location.replace(`${supplierSite}${window.location.pathname}${window.location.search}`);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  return null;
}
