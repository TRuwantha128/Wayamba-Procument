import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import DialogHost from "./components/DialogHost";
import "./index.css";

// Supplier-only build (supplier website and the Android / iPhone app): only the supplier portal.
// Staff build with VITE_SUPPLIER_SITE_URL: supplier pages open on the supplier website.
const supplierSite = String(import.meta.env.VITE_SUPPLIER_SITE_URL || "").replace(/\/+$/, "");
if (import.meta.env.VITE_SUPPLIER_APP === "1") {
  document.title = "Supplier Portal | Wayamba University of Sri Lanka";
  if (!window.location.pathname.startsWith("/supplier")) window.history.replaceState(null, "", "/supplier");
} else if (supplierSite && window.location.pathname.startsWith("/supplier") && !supplierSite.startsWith(window.location.origin)) {
  window.location.replace(`${supplierSite}${window.location.pathname}${window.location.search}`);
}

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App />
    <DialogHost />
  </React.StrictMode>,
);
