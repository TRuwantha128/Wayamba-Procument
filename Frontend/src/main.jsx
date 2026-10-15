import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import DialogHost from "./components/DialogHost";
import "./index.css";

// The Android / iPhone supplier app only has the supplier portal.
if (import.meta.env.VITE_SUPPLIER_APP === "1" && !window.location.pathname.startsWith("/supplier")) {
  window.history.replaceState(null, "", "/supplier");
}

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App />
    <DialogHost />
  </React.StrictMode>,
);
